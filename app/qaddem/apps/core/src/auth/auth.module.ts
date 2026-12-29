import { Body, CanActivate, ConflictException, Controller, ExecutionContext, ForbiddenException, Get, HttpCode, HttpException, Injectable, Module, Post, Query, Req, Res, SetMetadata, UnauthorizedException } from "@nestjs/common";
import { APP_GUARD, Reflector } from "@nestjs/core";
import { Database } from "../database";
import { verifyPassword } from "./password";
import { publicOrigin, RequestContext, sessionCookie, sessionToken, tokenHash, writeSession } from "./session";

import { GoogleProvider } from "./google";
import { GoogleFlow, stateCookie } from "./google-flow";

import { LoginDto, GoogleLinkDto, RegistrationDto, EmailCodeDto, ResetStartDto, ResetPasswordDto, GoogleConfirmDto } from "./dto/auth.dto";
import { AuthChallenges, challengeCookie } from "./auth-challenges";
import { LocalMail, localBetaEnabled, requireLocalBeta } from "./local-mail";
import type { SessionLoginResponse, GoogleStatusResponse, GoogleAuthorizationResponse, SessionIdentity, OnboardingStatus, AuthChallengeStatus, GoogleConfirmResponse, GoogleLinkStatus, PublicAuthStatus } from "@qaddem/contracts";

export const Public = () => SetMetadata("public", true);

@Injectable()
class SessionGuard implements CanActivate {
  constructor(private readonly db: Database, private readonly reflector: Reflector) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<RequestContext>();
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method) &&
        request.headers.origin !== publicOrigin) {
      throw new ForbiddenException(`Invalid request origin. Open ${publicOrigin} and try again.`);
    }
    if (this.reflector.getAllAndOverride<boolean>("public", [context.getHandler(), context.getClass()])) return true;
    const token = sessionToken(request);
    if (!token) throw new UnauthorizedException("Sign in to continue.");
    const session = await this.db.session.findUnique({
      where: { tokenHash: tokenHash(token) },
      include: { owner: { select: { id: true, email: true } } },
    });
    if (!session || session.expiresAt <= new Date()) throw new UnauthorizedException("Your session is invalid or expired. Sign in again.");
    request.owner = session.owner;
    return true;
  }
}

@Injectable()
class LoginLimiter {
  private windowEnds = 0;
  private attempts = 0;

  consume() {
    const now = Date.now();
    if (now >= this.windowEnds) {
      this.windowEnds = now + 60_000;
      this.attempts = 0;
    }
    if (this.attempts >= 5) throw new HttpException("Too many attempts. Try again in a minute.", 429);
    this.attempts++;
  }
}

interface CookieResponse {
  setHeader(name: string, value: string | string[]): void;
  redirect(status: number, path: string): void;
}

@Injectable()
class MailLimiter {
  private window = 0;
  private attempts = 0;

  consume() {
    requireLocalBeta();
    const minute = Math.floor(Date.now() / 60_000);
    if (this.window !== minute) {
      this.window = minute;
      this.attempts = 0;
    }
    if (this.attempts >= 20) throw new HttpException("Too many attempts. Try again in a minute.", 429);
    this.attempts++;
  }
}

const missingPasswordHash = "0".repeat(32) + ":" + "0".repeat(128);

@Controller("auth")
class AuthController {
  constructor(
    private readonly db: Database, private readonly limiter: LoginLimiter, private readonly google: GoogleProvider,
    private readonly flow: GoogleFlow, private readonly challenges: AuthChallenges, private readonly mailLimiter: MailLimiter,
  ) {}

  @Public()
  @Post("login")
  @HttpCode(200)
  async login(@Body() body: LoginDto,
    @Req() request: RequestContext, @Res({ passthrough: true }) response: CookieResponse): Promise<SessionLoginResponse> {
    this.limiter.consume();
    const { email, password } = body;

    const owner = await this.db.owner.findUnique({ where: { email: email.trim().toLowerCase() } });
    const matches = await verifyPassword(password, owner?.passwordHash ?? missingPasswordHash);
    if (!owner?.passwordHash || !matches) throw new UnauthorizedException("Email or password is incorrect.");
    const cookie = await this.db.$transaction(async tx => {
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "Owner" WHERE "id" = ${owner.id}::uuid
          AND "passwordHash" = ${owner.passwordHash} FOR UPDATE`;
      if (!locked.length) throw new UnauthorizedException("Email or password is incorrect.");
      return writeSession(tx, owner.id, request);
    });
    response.setHeader("Set-Cookie", cookie);
    return { id: owner.id, email: owner.email };
  }

  @Public()
  @Get("registration/status")
  registrationStatus(): PublicAuthStatus {
    return { enabled: localBetaEnabled };
  }

  @Public()
  @Post("register")
  @HttpCode(204)
  async register(@Body() body: RegistrationDto, @Req() request: RequestContext,
    @Res({ passthrough: true }) response: CookieResponse) {
    this.mailLimiter.consume();
    response.setHeader("Set-Cookie", await this.challenges.register(body, request));
  }

  @Public()
  @Post("reset/start")
  @HttpCode(204)
  async resetStart(@Body() body: ResetStartDto, @Req() request: RequestContext,
    @Res({ passthrough: true }) response: CookieResponse) {
    this.mailLimiter.consume();
    response.setHeader("Set-Cookie", await this.challenges.reset(body.email, request));
  }

  @Public()
  @Post("reset/finish")
  @HttpCode(204)
  async resetFinish(@Body() body: ResetPasswordDto, @Req() request: RequestContext,
    @Res({ passthrough: true }) response: CookieResponse) {
    await this.challenges.finishReset(body, request);
    response.setHeader("Set-Cookie", [challengeCookie("", 0), sessionCookie("", 0)]);
  }

  @Public()
  @Get("challenge")
  challenge(@Req() request: RequestContext): Promise<AuthChallengeStatus> {
    return this.challenges.status(request);
  }

  @Public()
  @Post("challenge/verify")
  @HttpCode(200)
  async verify(@Body() body: EmailCodeDto, @Req() request: RequestContext,
    @Res({ passthrough: true }) response: CookieResponse): Promise<SessionLoginResponse> {
    const result = await this.challenges.verify(body.code, request);
    response.setHeader("Set-Cookie", [challengeCookie("", 0), result.cookie]);
    return result.owner;
  }

  @Public()
  @Post("challenge/resend")
  @HttpCode(204)
  async resend(@Req() request: RequestContext) {
    this.mailLimiter.consume();
    await this.challenges.resend(request);
  }

  @Public()
  @Post("google/confirm")
  @HttpCode(200)
  async googleConfirm(@Body() body: GoogleConfirmDto, @Req() request: RequestContext,
    @Res({ passthrough: true }) response: CookieResponse): Promise<GoogleConfirmResponse> {
    this.mailLimiter.consume();
    const result = await this.challenges.confirmGoogle(body, request);
    if (!result) return { status: "verify-email" };
    response.setHeader("Set-Cookie", [challengeCookie("", 0), result.cookie]);
    return { status: "signed-in", owner: result.owner };
  }

  @Public()
  @Get("google/status")
  async googleStatus(): Promise<GoogleStatusResponse> {
    return { enabled: this.google.enabled() };
  }

  @Public()
  @Post("google/start")
  @HttpCode(200)
  async googleStart(@Res({ passthrough: true }) response: CookieResponse): Promise<GoogleAuthorizationResponse> {
    this.limiter.consume();
    const result = await this.flow.start();
    response.setHeader("Set-Cookie", result.cookie);
    return { url: result.url };
  }

  @Get("google/link-status")
  async googleLinkStatus(@Req() request: RequestContext): Promise<GoogleLinkStatus> {
    const owner = await this.db.owner.findUnique({
      where: { id: request.owner!.id }, select: { passwordHash: true, googleIdentity: true },
    });
    return { available: Boolean(owner?.passwordHash && !owner.googleIdentity) };
  }

  @Post("google/link")
  @HttpCode(200)
  async googleLink(@Body() body: GoogleLinkDto, @Req() request: RequestContext,
    @Res({ passthrough: true }) response: CookieResponse) {
    this.limiter.consume();
    const owner = await this.db.owner.findUnique({
      where: { id: request.owner!.id }, include: { googleIdentity: true },
    });
    if (!owner?.passwordHash || owner.googleIdentity) throw new ConflictException("Google linking is unavailable for this account.");
    const { password } = body;
    if (!await verifyPassword(password, owner.passwordHash)) {
      throw new UnauthorizedException("Password confirmation failed. Enter your current password and try again.");
    }
    const result = await this.flow.start(tokenHash(sessionToken(request)!), owner.passwordHash);
    response.setHeader("Set-Cookie", result.cookie);
    return { url: result.url };
  }

  @Public()
  @Get("google/callback")
  async googleCallback(@Query("state") state: unknown, @Query("code") code: unknown,
    @Req() request: RequestContext, @Res() response: CookieResponse) {
    try {
      const result = await this.flow.finish(request, state, code);
      response.setHeader("Set-Cookie", result ? [stateCookie("", 0), result.cookie] : stateCookie("", 0));
      response.redirect(303, result?.path ?? "/");
    } catch {
      response.setHeader("Set-Cookie", stateCookie("", 0));
      response.redirect(303, "/?google=failed");
    }
  }

  @Get("me")
  me(@Req() request: RequestContext): SessionIdentity {
    return request.owner!;
  }

  @Get("onboarding")
  async onboarding(@Req() request: RequestContext): Promise<OnboardingStatus> {
    const owner = await this.db.owner.findUniqueOrThrow({
      where: { id: request.owner!.id }, select: { onboardingCompleted: true },
    });
    return { completed: owner.onboardingCompleted };
  }

  @Post("onboarding/complete")
  @HttpCode(200)
  async completeOnboarding(@Req() request: RequestContext): Promise<OnboardingStatus> {
    await this.db.owner.update({
      where: { id: request.owner!.id }, data: { onboardingCompleted: true },
      select: { id: true },
    });
    return { completed: true };
  }

  @Post("logout")
  @HttpCode(204)
  async logout(@Req() request: RequestContext, @Res({ passthrough: true }) response: CookieResponse) {
    await this.db.session.deleteMany({ where: { tokenHash: tokenHash(sessionToken(request)!) } });
    response.setHeader("Set-Cookie", sessionCookie("", 0));
  }
}

@Module({ controllers: [AuthController], providers: [LoginLimiter, MailLimiter, GoogleProvider, GoogleFlow, AuthChallenges, LocalMail,
  { provide: APP_GUARD, useClass: SessionGuard }] })
export class AuthModule {}
