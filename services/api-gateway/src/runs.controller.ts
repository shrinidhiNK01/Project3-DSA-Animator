import { Body, Controller, Post, Req, UseGuards } from "@nestjs/common";
import { Request } from "express";
import { JwtAuthGuard } from "./jwt-auth.guard";
import { RunCodeDto } from "./runs.dto";
import { RunsService } from "./runs.service";

@UseGuards(JwtAuthGuard)
@Controller()
export class RunsController {
  constructor(private readonly runsService: RunsService) {}

  @Post("run")
  run(@Req() req: Request & { user: { sub: string } }, @Body() body: RunCodeDto) {
    return this.runsService.createRun(req.user.sub, body);
  }

  @Post("visualize")
  visualize(@Req() req: Request & { user: { sub: string } }, @Body() body: RunCodeDto) {
    return this.runsService.createRun(req.user.sub, body);
  }
}
