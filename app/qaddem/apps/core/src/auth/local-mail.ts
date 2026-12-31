import { Injectable, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { publicOrigin } from "./session";

export const localBetaEnabled = process.env.QADDEM_LOCAL_BETA === "1" &&
  /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(publicOrigin);

export function requireLocalBeta() {
  if (!localBetaEnabled) throw new NotFoundException();
}

@Injectable()
export class LocalMail {
  async sendCode(email: string, code: string, purpose: "registration" | "recovery" | "link") {
    requireLocalBeta();
    const subject = {
      registration: "Verify your Qaddem email",
      recovery: "Reset your Qaddem password",
      link: "Link Google to your Qaddem account",
    }[purpose];
    try {
      const response = await fetch("http://mailpit:8025/api/v1/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          From: { Email: "auth@qaddem.test", Name: "Qaddem" }, To: [{ Email: email }], Subject: subject,
          Text: `Your Qaddem code is ${code}. If you did not request this, ignore this email.\nرمز قدّم هو ${code}. إذا لم تطلب هذا الرمز، فتجاهل هذه الرسالة.`,
        }),
        redirect: "error",
        signal: AbortSignal.timeout(5_000),
      });
      if (response.ok) return;
    } catch {
      // Keep provider details and verification codes out of logs.
    }
    throw new ServiceUnavailableException("Unable to send a code. Try again shortly.");
  }
}
