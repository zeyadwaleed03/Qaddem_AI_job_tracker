import {
  coachAvailabilitySchema, matchAnalysisSchema, matchListSchema, matchRequestInputSchema, matchRequestResponseSchema,
  type MatchRequestInput,
} from "@qaddem/contracts";
import { request } from "../../api";

export const aiCoachApi = {
  async availability(signal?: AbortSignal) {
    return coachAvailabilitySchema.parse(await request("ai-coach/availability", { signal }));
  },
  async list(applicationId?: string, signal?: AbortSignal) {
    const query = applicationId ? "?applicationId=" + encodeURIComponent(applicationId) : "";
    return matchListSchema.parse(await request("ai-coach/matches" + query, { signal }));
  },
  async get(id: string, signal?: AbortSignal) {
    return matchAnalysisSchema.parse(await request("ai-coach/matches/" + id, { signal }));
  },
  async request(input: MatchRequestInput) {
    return matchRequestResponseSchema.parse(await request("ai-coach/matches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(matchRequestInputSchema.parse(input)),
    }));
  },
  async retry(id: string) {
    await request<void>("ai-coach/matches/" + id + "/retry", { method: "POST" });
  },
};
