import type { HealthResponse } from "@qaddem/contracts";

export function GET() {
  return Response.json({ service: "web", status: "ok" } satisfies HealthResponse);
}
