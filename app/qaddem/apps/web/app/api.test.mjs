import assert from "node:assert/strict";
import test from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { ApiError, apiErrorMessage, clearSession, applicationsKey, documentsKey, jobsKey, matchesKey, onboardingKey, getSession, request, sessionKey, previewKey } from "./api.ts";

test("a session query treats 401 as signed out and preserves other failures", async (t) => {
  const mock = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 401 }));
  assert.equal(await getSession(), null);
  assert.equal(mock.mock.calls[0].arguments[1].credentials, "same-origin");
  assert.equal(mock.mock.calls[0].arguments[1].cache, "no-store");
  mock.mock.mockImplementation(async () => new Response(null, { status: 503 }));
  await assert.rejects(getSession(), (error) => error instanceof ApiError && error.status === 503);
});

test("request supports empty logout and reports rate limits", async (t) => {
  const mock = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 204 }));
  assert.equal(await request("auth/logout", { method: "POST" }), undefined);
  mock.mock.mockImplementation(async () => new Response(null, { status: 429 }));
  await assert.rejects(request("auth/login", { method: "POST" }), (error) =>
    error.status === 429 && error.message === "Too many attempts. Try again in a minute.");
});

test("request preserves actionable API errors for display", async (t) => {
  const mock = t.mock.method(globalThis, "fetch", async () => new Response());
  for (const [status, message] of [
    [401, "Email or password is incorrect."],
    [403, "Invalid request origin. Open http://localhost:3000 and try again."],
    [429, "Too many attempts. Try again in a minute."],
    [503, "Google sign-in is currently unavailable. Use password sign-in."],
  ]) {
    mock.mock.mockImplementation(async () => Response.json({ statusCode: status, message }, { status }));
    await assert.rejects(request("auth/login"), (error) =>
      error instanceof ApiError && error.status === status && apiErrorMessage(error, "Fallback") === message);
  }
});

test("request handles non-JSON responses, internal errors and network failure", async (t) => {
  const mock = t.mock.method(globalThis, "fetch", async () => new Response("<html>Forbidden</html>", { status: 403 }));
  await assert.rejects(request("auth/login"), (error) =>
    error.status === 403 && error.message === "Access denied. Check that you are using the correct application address.");
  mock.mock.mockImplementation(async () => Response.json({ statusCode: 500, message: "Internal diagnostic" }, { status: 500 }));
  await assert.rejects(request("auth/login"), (error) =>
    error.status === 500 && error.message === "Request failed (HTTP 500). Try again.");
  mock.mock.mockImplementation(async () => { throw new TypeError("Failed to fetch"); });
  await assert.rejects(request("auth/login"), (error) =>
    error.status === 0 && error.message === "Unable to reach Qaddem. Check your connection and try again.");
  assert.equal(apiErrorMessage(new Error("Internal diagnostic"), "Fallback"), "Fallback");
});

test("logout clears all cached private previews and session", async () => {
  const client = new QueryClient();
  client.setQueryData(sessionKey, { email: "example@test.invalid" });
  client.setQueryData([...previewKey, "applications"], { feature: "Applications" });
  client.setQueryData(applicationsKey, [{ id: "application" }]);
  client.setQueryData([...applicationsKey, "application"], { notes: ["private"] });
  client.setQueryData(documentsKey, [{ id: "private-cv" }]);
  client.setQueryData(jobsKey, [{ id: "private-job" }]);
  client.setQueryData(matchesKey, [{ id: "private-match" }]);
  client.setQueryData([...matchesKey, "application"], [{ id: "private-application-match" }]);
  client.setQueryData([...onboardingKey, "owner"], { completed: true });
  await clearSession(client);
  assert.equal(client.getQueryData(sessionKey), null);
  assert.equal(client.getQueryData([...previewKey, "applications"]), undefined);
  assert.equal(client.getQueryData(applicationsKey), undefined);
  assert.equal(client.getQueryData([...applicationsKey, "application"]), undefined);
  assert.equal(client.getQueryData(documentsKey), undefined);
  assert.equal(client.getQueryData(jobsKey), undefined);
  assert.equal(client.getQueryData(matchesKey), undefined);
  assert.equal(client.getQueryData([...matchesKey, "application"]), undefined);
  assert.equal(client.getQueryData([...onboardingKey, "owner"]), undefined);
  client.clear();
});
