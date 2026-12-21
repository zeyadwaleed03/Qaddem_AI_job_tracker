import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import postcss from "postcss";
import tailwind from "@tailwindcss/postcss";
import { fileURLToPath } from "node:url";

const stylesheet = fileURLToPath(new URL("./styles.css", import.meta.url));

test("Tailwind compiles the existing workspace styles and both theme palettes", async () => {
  const result = await postcss([tailwind({ optimize: false })]).process(
    await readFile(stylesheet, "utf8"),
    { from: stylesheet },
  );
  assert.doesNotMatch(result.css, /@apply\b|@theme\b|@import\s+["']tailwindcss/);
  for (const [selector, background, ink] of [
    [":root", "#faf9f6", "#20251f"],
    [':root[data-theme="dark"]', "#141a15", "#f1f3ec"],
  ]) {
    const rules = [];
    result.root.walkRules(selector, (rule) => rules.push(rule));
    assert.ok(rules.some((rule) =>
      rule.nodes.some((node) => node.prop === "--q-background" && node.value === background) &&
      rule.nodes.some((node) => node.prop === "--q-ink" && node.value === ink),
    ), selector);
  }
  assert.match(result.css, /\.feature\s*\{/);
  assert.match(result.css, /background-color:\s*var\(--q-primary\)/);
});
