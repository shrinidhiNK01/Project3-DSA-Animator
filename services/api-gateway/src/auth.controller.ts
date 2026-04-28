import {
  Body,
  Controller,
  Get,
  Headers,
  Ip,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { Request } from "express";
import { AuthService } from "./auth.service";
import { LoginDto, LogoutDto, RefreshDto, SignupDto } from "./auth.dto";
import { JwtAuthGuard } from "./jwt-auth.guard";

@Controller("auth")
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post("signup")
  signup(
    @Body() body: SignupDto,
    @Headers("user-agent") userAgent?: string,
    @Ip() ip?: string,
  ) {
    return this.authService.signup(body.email, body.password, userAgent, ip);
  }

  @Post("login")
  login(
    @Body() body: LoginDto,
    @Headers("user-agent") userAgent?: string,
    @Ip() ip?: string,
  ) {
    return this.authService.login(body.email, body.password, userAgent, ip);
  }

  @Post("refresh")
  refresh(@Body() body: RefreshDto) {
    return this.authService.rotateRefreshToken(body.refreshToken);
  }

  @UseGuards(JwtAuthGuard)
  @Get("me")
  me(@Req() req: Request & { user: { sub: string; email: string; plan: string } }) {
    return req.user;
  }

  @UseGuards(JwtAuthGuard)
  @Post("logout")
  logout(
    @Req() req: Request & { user: { sub: string }; accessToken: string },
    @Body() body: LogoutDto,
  ) {
    return this.authService.logout(req.user.sub, body.refreshToken, req.accessToken);
  }
}
