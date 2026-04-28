import { NestFactory } from "@nestjs/core";
import { RealtimeModule } from "./realtime.module";

async function bootstrap() {
  const app = await NestFactory.create(RealtimeModule);
  app.enableCors();
  await app.listen(process.env.PORT ? Number(process.env.PORT) : 3002);
}

bootstrap();
