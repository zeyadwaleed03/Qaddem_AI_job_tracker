import {
  applicationDetailSchema, applicationInputSchema, applicationListSchema,
  applicationNoteInputSchema, applicationUpdateSchema,
  type ApplicationInput, type ApplicationUpdate,
} from "@qaddem/contracts";
import { applicationsKey, request } from "../../api";

export const applicationDetailKey = (id: string) => [...applicationsKey, id] as const;

const json = (method: string, body: ApplicationInput | ApplicationUpdate | { text: string }) => ({
  method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
});

export const applicationsApi = {
  async list(signal?: AbortSignal) {
    return applicationListSchema.parse(await request("applications", { signal }));
  },
  async detail(id: string, signal?: AbortSignal) {
    return applicationDetailSchema.parse(await request("applications/" + id, { signal }));
  },
  async create(input: ApplicationInput) {
    return applicationDetailSchema.parse(await request("applications", json("POST", applicationInputSchema.parse(input))));
  },
  async update(id: string, input: ApplicationUpdate) {
    return applicationDetailSchema.parse(await request("applications/" + id, json("PATCH", applicationUpdateSchema.parse(input))));
  },
  async note(id: string, text: string) {
    return applicationDetailSchema.parse(await request("applications/" + id + "/notes", json("POST", applicationNoteInputSchema.parse({ text }))));
  },
  remove(id: string) {
    return request<void>("applications/" + id, { method: "DELETE" });
  },
};
