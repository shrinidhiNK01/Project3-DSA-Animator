import { randomUUID, createHash } from "node:crypto";
import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import * as argon2 from "argon2";
import { PrismaService } from "./prisma.service";
import { RedisService } from "./redis.service";

type TokenPair = { accessToken: string; refreshToken: string };

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly redis: RedisService,
  ) {}

  private hashToken(token: string) {
    return createHash("sha256").update(token).digest("hex");
  }

  private async signTokens(user: { id: string; email: string; plan: string }): Promise<TokenPair> {
    const accessToken = await this.jwt.signAsync({
      sub: user.id,
      email: user.email,
      plan: user.plan,
    });
    const refreshToken = randomUUID() + "." + randomUUID();
    return { accessToken, refreshToken };
  }

  async signup(email: string, password: string, userAgent?: string, ip?: string) {
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ForbiddenException("Email already in use");
    }
    const passwordHash = await argon2.hash(password);
    const user = await this.prisma.user.create({
      data: { email, passwordHash },
    });
    return this.issueSession(user, userAgent, ip);
  }

  async login(email: string, password: string, userAgent?: string, ip?: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || !(await argon2.verify(user.passwordHash, password))) {
      throw new UnauthorizedException("Invalid credentials");
    }
    return this.issueSession(user, userAgent, ip);
  }

  private async issueSession(
    user: { id: string; email: string; plan: string },
    userAgent?: string,
    ip?: string,
  ) {
    const tokens = await this.signTokens(user);
    const tokenHash = this.hashToken(tokens.refreshToken);
    const tokenFamily = randomUUID();
    await this.prisma.refreshTokenSession.create({
      data: {
        userId: user.id,
        tokenHash,
        tokenFamily,
        userAgent,
        ipAddress: ip,
        expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 14),
      },
    });
    return {
      user: { id: user.id, email: user.email, plan: user.plan },
      ...tokens,
    };
  }

  async rotateRefreshToken(token: string) {
    const tokenHash = this.hashToken(token);
    const session = await this.prisma.refreshTokenSession.findFirst({
      where: { tokenHash, isRevoked: false, expiresAt: { gt: new Date() } },
      include: { user: true },
    });
    if (!session) {
      throw new UnauthorizedException("Invalid refresh token");
    }
    await this.prisma.refreshTokenSession.update({
      where: { id: session.id },
      data: { isRevoked: true },
    });
    const issued = await this.signTokens(session.user);
    await this.prisma.refreshTokenSession.create({
      data: {
        userId: session.user.id,
        tokenHash: this.hashToken(issued.refreshToken),
        tokenFamily: session.tokenFamily,
        replacedById: session.id,
        expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 14),
      },
    });
    return issued;
  }

  async logout(userId: string, refreshToken?: string, accessToken?: string) {
    if (refreshToken) {
      await this.prisma.refreshTokenSession.updateMany({
        where: { userId, tokenHash: this.hashToken(refreshToken), isRevoked: false },
        data: { isRevoked: true },
      });
    } else {
      await this.prisma.refreshTokenSession.updateMany({
        where: { userId, isRevoked: false },
        data: { isRevoked: true },
      });
    }
    if (accessToken) {
      const payload = await this.jwt.decode(accessToken);
      const expiresInSec =
        typeof payload === "object" && payload && "exp" in payload
          ? Math.max(Number(payload.exp) - Math.floor(Date.now() / 1000), 1)
          : 60 * 15;
      await this.redis
        .getClient()
        .set(`denylist:${this.hashToken(accessToken)}`, "1", "EX", expiresInSec);
    }
  }

  async validateAccessToken(token: string) {
    const denylistKey = `denylist:${this.hashToken(token)}`;
    const isDenied = await this.redis.getClient().get(denylistKey);
    if (isDenied) {
      throw new UnauthorizedException("Token revoked");
    }
    return this.jwt.verifyAsync(token);
  }
}
