import { HttpModule } from "@nestjs/axios";
import { MiddlewareConsumer, Module, NestModule } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_GUARD } from "@nestjs/core";
import { JwtModule } from "@nestjs/jwt";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { AppController } from "./health.controller";
import { AuthController } from "./auth.controller";
import { ProjectsController } from "./projects.controller";
import { RunsController } from "./runs.controller";
import { AuthService } from "./auth.service";
import { PrismaService } from "./prisma.service";
import { RedisService } from "./redis.service";
import { RunsService } from "./runs.service";
import { ObservabilityService } from "./observability.service";
import { RequestLoggerMiddleware } from "./request-logger.middleware";
import { MaintenanceService } from "./maintenance.service";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    HttpModule,
    JwtModule.register({
      secret: process.env.JWT_ACCESS_SECRET || "dev-access-secret",
      signOptions: { expiresIn: "15m" },
    }),
    ThrottlerModule.forRoot([
      {
        ttl: 60_000,
        limit: 30,
      },
    ]),
  ],
  controllers: [AppController, AuthController, ProjectsController, RunsController],
  providers: [
    PrismaService,
    RedisService,
    AuthService,
    RunsService,
    ObservabilityService,
    MaintenanceService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestLoggerMiddleware).forRoutes("*");
  }
}
