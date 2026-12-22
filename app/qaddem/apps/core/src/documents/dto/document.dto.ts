import { Transform } from "class-transformer";
import { IsInt, IsNotEmpty, IsString, Max, MaxLength, Min, Matches } from "class-validator";
import type { CreateDocumentInput, PdfVersionInput } from "@qaddem/contracts";

export class CreatePdfVersionDto implements PdfVersionInput {
  @Transform(({ value }) => typeof value === "string" ? value.trim() : value)
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  @Matches(/^[^/\\\u0000-\u001f\u007f]+\.pdf$/i)
  filename!: string;

  @IsInt()
  @Min(1)
  @Max(5 * 1024 * 1024)
  size!: number;
}

export class CreateDocumentDto extends CreatePdfVersionDto implements CreateDocumentInput {
  @Transform(({ value }) => typeof value === "string" ? value.trim() : value)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title!: string;
}
