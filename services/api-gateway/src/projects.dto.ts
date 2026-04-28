import { IsIn, IsOptional, IsString, MaxLength } from "class-validator";

export class CreateProjectDto {
  @IsString()
  @MaxLength(120)
  name!: string;

  @IsString()
  @IsIn(["javascript", "python"])
  language!: string;

  @IsOptional()
  metadata?: Record<string, unknown>;
}
