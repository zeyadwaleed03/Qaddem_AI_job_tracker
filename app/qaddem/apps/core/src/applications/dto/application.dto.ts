import { PartialType } from "@nestjs/mapped-types";
import { Transform } from "class-transformer";
import { IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength, ValidateIf, IsUrl, IsUUID } from "class-validator";
import { Stage } from "../../generated/prisma/enums";
import type { ApplicationInput, ApplicationNoteInput, ApplicationUpdate } from "@qaddem/contracts";

const Trim = () => Transform(({ value }) => typeof value === "string" ? value.trim() : value);

export class CreateApplicationDto implements ApplicationInput {
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  company!: string;

  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  role!: string;

  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(2048)
  @IsUrl({ protocols: ["http", "https"], require_protocol: true, require_tld: false, disallow_auth: true })
  url?: string | null;

  @IsOptional()
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  source?: string | null;

  @IsOptional()
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  location?: string | null;

  @ValidateIf((_object, value) => value !== undefined)
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(50_000)
  postingText?: string;
}

export class UpdateApplicationDto extends PartialType(CreateApplicationDto, { skipNullProperties: false }) implements ApplicationUpdate {
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(Stage)
  stage?: Stage;

  @IsOptional()
  @IsUUID()
  cvVersionId?: string | null;
}

export class AddApplicationNoteDto implements ApplicationNoteInput {
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(10_000)
  text!: string;
}
