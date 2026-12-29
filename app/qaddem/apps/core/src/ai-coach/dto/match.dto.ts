import { IsIn, IsUUID, ValidateIf } from "class-validator";
import { matchLanguageSchema, type MatchRequestInput } from "@qaddem/contracts";

export class RequestMatchDto implements MatchRequestInput {
  @IsUUID()
  applicationId!: string;

  @IsUUID()
  cvVersionId!: string;

  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID()
  postingRevisionId?: string;

  @ValidateIf((_object, value) => value !== undefined)
  @IsIn(["KEYWORDS", "OFFLINE"])
  mode?: MatchRequestInput["mode"];

  @ValidateIf((_object, value) => value !== undefined)
  @IsIn(matchLanguageSchema.options)
  language?: MatchRequestInput["language"];
}

export class ListMatchesQueryDto {
  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID()
  applicationId?: string;
}
