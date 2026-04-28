import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { Request } from "express";
import { PrismaService } from "./prisma.service";
import { JwtAuthGuard } from "./jwt-auth.guard";
import { CreateProjectDto } from "./projects.dto";

@UseGuards(JwtAuthGuard)
@Controller("projects")
export class ProjectsController {
  constructor(private readonly prisma: PrismaService) {}

  @Post()
  create(
    @Req() req: Request & { user: { sub: string } },
    @Body() body: CreateProjectDto,
  ) {
    return this.prisma.project.create({
      data: {
        userId: req.user.sub,
        name: body.name,
        language: body.language,
        metadata: body.metadata ?? {},
      },
    });
  }

  @Get()
  list(@Req() req: Request & { user: { sub: string } }) {
    return this.prisma.project.findMany({
      where: { userId: req.user.sub },
      orderBy: { updatedAt: "desc" },
    });
  }

  @Get(":id")
  get(@Req() req: Request & { user: { sub: string } }, @Param("id") id: string) {
    return this.prisma.project.findFirstOrThrow({
      where: { id, userId: req.user.sub },
      include: { files: true },
    });
  }

  @Delete(":id")
  delete(@Req() req: Request & { user: { sub: string } }, @Param("id") id: string) {
    return this.prisma.project.deleteMany({
      where: { id, userId: req.user.sub },
    });
  }
}
