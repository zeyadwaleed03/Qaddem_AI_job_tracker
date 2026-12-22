import { IsEmail, IsString, Length, MaxLength } from "class-validator";
import type { LoginInput, GoogleLinkInput } from "@qaddem/contracts";

export class LoginDto implements LoginInput {
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @Length(12, 256)
  password!: string;
}

export class GoogleLinkDto implements GoogleLinkInput {
  @IsString()
  @Length(1, 256)
  password!: string;
}
