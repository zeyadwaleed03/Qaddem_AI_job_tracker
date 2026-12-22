import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { normalizeTheme, themes } from "./theme.ts";

test("theme accepts each supported preference and defaults to system", () => {
  for (const theme of themes) assert.equal(normalizeTheme(theme), theme);
  for (const invalid of [undefined, "", "Dark", "auto", "invalid"]) {
    assert.equal(normalizeTheme(invalid), "system");
  }
});

function luminance(hex) {
  const channels = hex.match(/.{2}/g).map((value) => parseInt(value, 16) / 255);
  const linear = channels.map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}

test("text, action labels, focus rings and input boundaries meet contrast targets in both palettes", async () => {
  const source = await readFile(new URL("./tokens.css", import.meta.url), "utf8");
  const pairs = Object.fromEntries([...source.matchAll(/--q-([\w-]+): light-dark\(#([a-f\d]{6}), #([a-f\d]{6})\)/g)]
    .map(([, name, light, dark]) => [name, [light, dark]]));
  for (const mode of [0, 1]) {
    for (const [foreground, background, minimum] of [
      ["ink", "background", 4.5], ["ink", "surface", 4.5],
      ["ink", "selection", 4.5], ["muted", "background", 4.5],
      ["muted", "surface", 4.5], ["on-primary", "primary", 4.5],
      ["error", "background", 4.5], ["error", "surface", 4.5],
      ["primary", "background", 3], ["primary", "surface", 3],
      ["control-border", "background", 3], ["control-border", "surface", 3],
    ]) {
      const values = [luminance(pairs[foreground][mode]), luminance(pairs[background][mode])].sort((a, b) => a - b);
      const contrast = (values[1] + 0.05) / (values[0] + 0.05);
      assert.ok(contrast >= minimum, `${themes[mode]} ${foreground}/${background}: ${contrast.toFixed(2)} < ${minimum}`);
    }
  }
});
