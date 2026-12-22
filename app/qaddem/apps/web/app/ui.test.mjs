import assert from "node:assert/strict";
import test from "node:test";
import { cn } from "./lib/utils.ts";

test("shadcn class merging respects component overrides", () => {
  assert.equal(cn("px-3 text-sm", "px-4", { "text-base": true }), "px-4 text-base");
  assert.equal(cn("bg-primary", false, undefined, "bg-surface"), "bg-surface");
});
