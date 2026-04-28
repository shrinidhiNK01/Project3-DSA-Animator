import { Injectable, Logger } from "@nestjs/common";
import { HttpService } from "@nestjs/axios";
import { AxiosResponse } from "axios";
import { firstValueFrom } from "rxjs";
import { PrismaService } from "./prisma.service";
import { RedisService } from "./redis.service";
import { RunCodeDto } from "./runs.dto";

@Injectable()
export class RunsService {
  private readonly logger = new Logger(RunsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly http: HttpService,
  ) {}

  async createRun(userId: string, body: RunCodeDto) {
    const run = await this.prisma.executionRun.create({
      data: {
        userId,
        projectId: body.projectId,
        language: body.language,
        code: body.code,
        stdin: body.stdin,
        status: "queued",
      },
    });
    await this.redis
      .getClient()
      .publish(`run:${run.id}:status`, JSON.stringify({ runId: run.id, status: "queued" }));
    this.dispatchToRuntime(run.id, body).catch((error) => {
      this.logger.error(`run dispatch failed ${run.id}`, error);
    });
    return { runId: run.id, status: "queued" };
  }

  private async dispatchToRuntime(runId: string, body: RunCodeDto) {
    await this.prisma.executionRun.update({
      where: { id: runId },
      data: { status: "running", startedAt: new Date() },
    });
    await this.redis
      .getClient()
      .publish(`run:${runId}:status`, JSON.stringify({ runId, status: "running" }));

    const runtimeUrl = process.env.RUNTIME_ENGINE_URL || "http://localhost:9000";
    try {
      const response = await firstValueFrom<AxiosResponse<Record<string, unknown>>>(
        this.http.post(`${runtimeUrl}/execute`, { runId, ...body }),
      );
      await this.prisma.executionRun.update({
        where: { id: runId },
        data: { status: "completed", completedAt: new Date(), result: response.data },
      });
      await this.redis
        .getClient()
        .publish(
          `run:${runId}:status`,
          JSON.stringify({ runId, status: "completed" }),
        );
    } catch (error) {
      await this.prisma.executionRun.update({
        where: { id: runId },
        data: { status: "failed", completedAt: new Date(), error: String(error) },
      });
      await this.redis
        .getClient()
        .publish(`run:${runId}:status`, JSON.stringify({ runId, status: "failed" }));
      throw error;
    }
  }
}
