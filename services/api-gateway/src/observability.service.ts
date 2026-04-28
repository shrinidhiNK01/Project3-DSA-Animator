import { Injectable } from "@nestjs/common";

@Injectable()
export class ObservabilityService {
  private requestCount = 0;
  private errorCount = 0;

  recordRequest() {
    this.requestCount += 1;
  }

  recordError() {
    this.errorCount += 1;
  }

  snapshot() {
    return {
      requests_total: this.requestCount,
      errors_total: this.errorCount,
      uptime_seconds: Math.floor(process.uptime()),
    };
  }
}
