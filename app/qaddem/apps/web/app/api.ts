import type { SessionIdentity } from "@qaddem/contracts";
import type { QueryClient } from "@tanstack/react-query";

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function asError(error: unknown): Error {
  return error instanceof Error ? error : new Error("Request failed");
}

export function apiErrorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

async function responseError(response: Response): Promise<ApiError> {
  const fallbackMessages: Record<number, string> = {
    400: "The request was invalid. Check your details and try again.",
    401: "Authentication failed. Check your details or sign in again.",
    403: "Access denied. Check that you are using the correct application address.",
    404: "The requested resource could not be found.",
    429: "Too many attempts. Try again in a minute.",
    503: "The service is temporarily unavailable. Try again shortly.",
  };
  const fallback = fallbackMessages[response.status] ?? `Request failed (HTTP ${response.status}). Try again.`;
  // Only display structured client errors and explicitly returned service-unavailable messages.
  if (response.status < 500 || response.status === 503) {
    try {
      const body = await response.json();
      if (body?.statusCode === response.status && typeof body.message === "string" && body.message.trim()) {
        return new ApiError(response.status, body.message);
      }
    } catch {
      // Proxies may return HTML or an empty response instead of JSON.
    }
  }
  return new ApiError(response.status, fallback);
}

export const sessionKey = ["session"] as const;
export const onboardingKey = ["onboarding"] as const;
export const previewKey = ["preview"] as const;
export const jobsKey = ["jobs"] as const;
export const documentsKey = ["documents"] as const;
export const applicationsKey = ["applications"] as const;
export const publicAuthStatusKey = ["public-auth-status"] as const;
export const authChallengeKey = ["auth-challenge"] as const;
export const googleLinkStatusKey = ["google-link-status"] as const;
export const googleStatusKey = ["google-status"] as const;
export const matchesKey = ["matches"] as const;

export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch("/api/" + path, {
      ...options, credentials: "same-origin", cache: "no-store",
    });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw new ApiError(0, "Unable to reach Qaddem. Check your connection and try again.");
  }
  if (!response.ok) throw await responseError(response);
  return response.status === 204 ? undefined as T : await response.json() as T;
}

export async function getSession(signal?: AbortSignal) {
  try {
    return await request<SessionIdentity>("auth/me", { signal });
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

export async function clearSession(client: QueryClient) {
  await client.cancelQueries({ queryKey: sessionKey });
  await client.cancelQueries({ queryKey: onboardingKey });
  await client.cancelQueries({ queryKey: previewKey });
  await client.cancelQueries({ queryKey: applicationsKey });
  await client.cancelQueries({ queryKey: documentsKey });
  await client.cancelQueries({ queryKey: jobsKey });
  await client.cancelQueries({ queryKey: matchesKey });
  await client.cancelQueries({ queryKey: googleLinkStatusKey });
  await client.cancelQueries({ queryKey: authChallengeKey });
  client.removeQueries({ queryKey: onboardingKey });
  client.removeQueries({ queryKey: previewKey });
  client.removeQueries({ queryKey: applicationsKey });
  client.removeQueries({ queryKey: documentsKey });
  client.removeQueries({ queryKey: jobsKey });
  client.removeQueries({ queryKey: matchesKey });
  client.removeQueries({ queryKey: googleLinkStatusKey });
  client.removeQueries({ queryKey: authChallengeKey });
  client.setQueryData(sessionKey, null);
}
