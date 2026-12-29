import { Injectable, ServiceUnavailableException, UnauthorizedException } from "@nestjs/common";
import { OAuth2Client } from "google-auth-library";
import { publicOrigin } from "./session";

export interface GoogleIdentity {
  subject: string;
  email: string;
  mailboxVerifiedByGoogle: boolean;
}

@Injectable()
export class GoogleProvider {
  private readonly clientId = process.env.GOOGLE_CLIENT_ID;
  private readonly clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  private readonly callback = publicOrigin + "/api/auth/google/callback";

  enabled() {
    return Boolean(this.clientId && this.clientSecret);
  }

  authorizationUrl(state: string, challenge: string, nonce: string) {
    if (!this.enabled()) throw new ServiceUnavailableException("Google sign-in is currently unavailable. Use password sign-in.");
    const params = new URLSearchParams({
      client_id: this.clientId!, redirect_uri: this.callback,
      response_type: "code", scope: "openid email", state, nonce,
      code_challenge: challenge, code_challenge_method: "S256", prompt: "select_account",
    });
    return "https://accounts.google.com/o/oauth2/v2/auth?" + params;
  }

  async exchange(code: string, verifier: string, nonce: string): Promise<GoogleIdentity> {
    if (!this.enabled()) throw new ServiceUnavailableException("Google sign-in is currently unavailable. Use password sign-in.");
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code, code_verifier: verifier, client_id: this.clientId!,
        client_secret: this.clientSecret!, redirect_uri: this.callback, grant_type: "authorization_code",
      }),
      signal: AbortSignal.timeout(10_000),
      redirect: "error",
    });
    if (!response.ok) throw new UnauthorizedException();
    const result = await response.json() as { id_token?: string };
    if (!result.id_token) throw new UnauthorizedException();
    const client = new OAuth2Client(this.clientId);
    const ticket = await client.verifyIdToken({ idToken: result.id_token, audience: this.clientId });
    const payload = ticket.getPayload();
    if (!payload?.sub || !payload.email || payload.email_verified !== true || payload.nonce !== nonce) {
      throw new UnauthorizedException();
    }
    const email = payload.email.trim().toLowerCase();
    return {
      subject: payload.sub,
      email,
      mailboxVerifiedByGoogle: email.endsWith("@gmail.com") || Boolean(payload.hd),
    };
  }
}
