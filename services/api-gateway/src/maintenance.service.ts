import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { PrismaService } from "./prisma.service";

@Injectable()
export class MaintenanceService implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    this.timer = setInterval(async () => {
      const now = new Date();
      await this.prisma.refreshTokenSession.deleteMany({
        where: { expiresAt: { lt: now } },
      });
      await this.prisma.executionRun.deleteMany({
        where: {
          status: { in: ["completed", "failed"] },
          completedAt: { lt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 7) },
        },
      });
    }, 1000 * 60 * 30);
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }
}
