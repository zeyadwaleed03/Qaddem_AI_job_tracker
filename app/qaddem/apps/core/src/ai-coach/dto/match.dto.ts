import { IsUUID, ValidateIf } from "class-validator";
import type { MatchRequestInput } from "@qaddem/contracts";

export class RequestMatchDto implements MatchRequestInput {
  @IsUUID()
  applicationId!: string;

  @IsUUID()
  cvVersionId!: string;

  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID()
  postingRevisionId?: string;
}

export class ListMatchesQueryDto {
  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID()
  applicationId?: string;
}
