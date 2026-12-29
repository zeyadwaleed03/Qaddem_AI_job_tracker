import { IsEmail, IsString, Length, Matches, MaxLength, ValidateIf } from "class-validator";
import {
  passwordComposition, passwordMaximum, passwordMinimum,
  type LoginInput, type GoogleLinkInput, type EmailCodeInput, type GoogleConfirmInput,
  type RegistrationInput, type ResetPasswordInput, type ResetStartInput,
} from "@qaddem/contracts";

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

export class ResetStartDto implements ResetStartInput {
  @IsEmail()
  @MaxLength(254)
  email!: string;
}

class NewPasswordDto {
  @IsString()
  @Length(passwordMinimum, passwordMaximum)
  @Matches(passwordComposition)
  password!: string;
}

export class RegistrationDto extends NewPasswordDto implements RegistrationInput {
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @MaxLength(passwordMaximum)
  confirmPassword!: string;
}

export class EmailCodeDto implements EmailCodeInput {
  @IsString()
  @Matches(/^\d{6}$/)
  code!: string;
}

export class ResetPasswordDto extends NewPasswordDto implements ResetPasswordInput {
  @IsString()
  @Matches(/^\d{6}$/)
  code!: string;
}

export class GoogleConfirmDto implements GoogleConfirmInput {
  @ValidateIf((_object: GoogleConfirmDto, value: unknown) => value !== undefined)
  @IsString()
  @Length(1, passwordMaximum)
  password?: string;
}
