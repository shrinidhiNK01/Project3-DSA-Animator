import { Controller, Get } from "@nestjs/common";
import { ObservabilityService } from "./observability.service";

@Controller()
export class AppController {
  constructor(private readonly obs: ObservabilityService) {}

  @Get("health")
  health() {
    return { status: "ok", service: "api-gateway" };
  }

  @Get("ready")
  ready() {
    return { status: "ready", service: "api-gateway" };
  }

  @Get("metrics")
  metrics() {
    return this.obs.snapshot();
  }
}
