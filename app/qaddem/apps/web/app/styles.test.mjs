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
  const palettes = [];
  result.root.walkRules(":root", (rule) => palettes.push(rule));
  assert.ok(palettes.some((rule) =>
    rule.nodes.some((node) => node.prop === "--q-background" && node.value === "light-dark(#faf9f6, #141a15)") &&
    rule.nodes.some((node) => node.prop === "--q-ink" && node.value === "light-dark(#20251f, #f1f3ec)") &&
    rule.nodes.some((node) => node.prop === "color-scheme" && node.value === "light dark"),
  ));
  for (const theme of ["light", "dark"]) {
    const rules = [];
    result.root.walkRules(`:root[data-theme="${theme}"]`, (rule) => rules.push(rule));
    assert.ok(rules.some((rule) =>
      rule.nodes.some((node) => node.prop === "color-scheme" && node.value === theme),
    ), theme);
  }
  assert.match(result.css, /\.feature\s*\{/);
  assert.match(result.css, /background-color:\s*var\(--q-primary\)/);
});
