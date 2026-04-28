import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { RuntimeGateway } from "./runtime.gateway";

@Module({
  imports: [
    JwtModule.register({
      secret: process.env.JWT_ACCESS_SECRET || "dev-access-secret",
    }),
  ],
  providers: [RuntimeGateway],
})
export class RealtimeModule {}
