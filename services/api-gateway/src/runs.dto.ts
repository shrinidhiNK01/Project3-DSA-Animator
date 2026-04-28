import { IsIn, IsOptional, IsString } from "class-validator";

export class RunCodeDto {
  @IsString()
  projectId!: string;

  @IsString()
  @IsIn(["javascript", "python"])
  language!: "javascript" | "python";

  @IsString()
  code!: string;

  @IsOptional()
  @IsString()
  stdin?: string;
}
