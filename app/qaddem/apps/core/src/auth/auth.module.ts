import { Body, CanActivate, Controller, ExecutionContext, ForbiddenException, Get, HttpCode, HttpException, Injectable, Module, Post, Query, Req, Res, SetMetadata, UnauthorizedException } from "@nestjs/common";
import { APP_GUARD, Reflector } from "@nestjs/core";
import { Database } from "../database";
import { validCredentials, verifyPassword } from "./password";
import { publicOrigin, RequestContext, issueSession, sessionCookie, sessionToken, tokenHash } from "./session";

import { GoogleProvider } from "./google";
import { GoogleFlow, stateCookie } from "./google-flow";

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

@Controller("auth")
class AuthController {
  constructor(private readonly db: Database, private readonly limiter: LoginLimiter, private readonly google: GoogleProvider, private readonly flow: GoogleFlow) {}

  @Public()
  @Post("login")
  @HttpCode(200)
  async login(@Body() body: { email?: unknown; password?: unknown } | undefined,
    @Req() request: RequestContext, @Res({ passthrough: true }) response: CookieResponse) {
    this.limiter.consume();
    const email = body?.email;
    const password = body?.password;
    if (!validCredentials(email, password) || typeof password !== "string") {
      throw new UnauthorizedException("Enter a valid email address and a password of 12–256 characters.");
    }

    const owner = await this.db.owner.findUnique({ where: { singleton: 1 } });
    // Derive a key even for an unlisted email when an owner exists.
    const matches = owner && await verifyPassword(password, owner.passwordHash);
    if (!owner || !matches || owner.email !== email.trim().toLowerCase()) {
      throw new UnauthorizedException("Email or password is incorrect.");
    }
    response.setHeader("Set-Cookie", await issueSession(this.db, owner.id, request));
    return { email: owner.email };
  }

  @Public()
  @Get("google/status")
  async googleStatus() {
    return { enabled: this.google.enabled() };
  }

  @Public()
  @Post("google/start")
  @HttpCode(200)
  async googleStart(@Res({ passthrough: true }) response: CookieResponse) {
    this.limiter.consume();
    const result = await this.flow.start();
    response.setHeader("Set-Cookie", result.cookie);
    return { url: result.url };
  }

  @Post("google/link")
  @HttpCode(200)
  async googleLink(@Body() body: { password?: unknown }, @Req() request: RequestContext,
    @Res({ passthrough: true }) response: CookieResponse) {
    this.limiter.consume();
    const owner = await this.db.owner.findUnique({ where: { id: request.owner!.id } });
    const password = body?.password;
    if (!owner || typeof password !== "string" || password.length > 256 ||
        !await verifyPassword(password, owner.passwordHash)) {
      throw new UnauthorizedException("Password confirmation failed. Enter your current password and try again.");
    }
    const result = await this.flow.start(tokenHash(sessionToken(request)!));
    response.setHeader("Set-Cookie", result.cookie);
    return { url: result.url };
  }

  @Public()
  @Get("google/callback")
  async googleCallback(@Query("state") state: unknown, @Query("code") code: unknown,
    @Req() request: RequestContext, @Res() response: CookieResponse) {
    try {
      const cookie = await this.flow.finish(request, state, code);
      response.setHeader("Set-Cookie", cookie ? [stateCookie("", 0), cookie] : stateCookie("", 0));
      response.redirect(303, "/");
    } catch {
      response.setHeader("Set-Cookie", stateCookie("", 0));
      response.redirect(303, "/?google=failed");
    }
  }

  @Get("me")
  me(@Req() request: RequestContext) {
    return request.owner;
  }

  @Post("logout")
  @HttpCode(204)
  async logout(@Req() request: RequestContext, @Res({ passthrough: true }) response: CookieResponse) {
    await this.db.session.deleteMany({ where: { tokenHash: tokenHash(sessionToken(request)!) } });
    response.setHeader("Set-Cookie", sessionCookie("", 0));
  }
}

@Module({ controllers: [AuthController], providers: [LoginLimiter, GoogleProvider, GoogleFlow,
  { provide: APP_GUARD, useClass: SessionGuard }] })
export class AuthModule {}
