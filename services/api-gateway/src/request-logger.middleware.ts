import { randomUUID } from "node:crypto";
import { Injectable, NestMiddleware } from "@nestjs/common";
import { NextFunction, Request, Response } from "express";
import { ObservabilityService } from "./observability.service";

@Injectable()
export class RequestLoggerMiddleware implements NestMiddleware {
  constructor(private readonly obs: ObservabilityService) {}

  use(req: Request, res: Response, next: NextFunction) {
    const requestId = req.headers["x-request-id"]?.toString() || randomUUID();
    const start = Date.now();
    this.obs.recordRequest();
    res.setHeader("x-request-id", requestId);
    res.on("finish", () => {
      const latency = Date.now() - start;
      const payload = {
        requestId,
        method: req.method,
        path: req.originalUrl,
        statusCode: res.statusCode,
        latencyMs: latency,
        timestamp: new Date().toISOString(),
      };
      if (res.statusCode >= 500) {
        this.obs.recordError();
      }
      console.log(JSON.stringify(payload));
    });
    next();
  }
}
