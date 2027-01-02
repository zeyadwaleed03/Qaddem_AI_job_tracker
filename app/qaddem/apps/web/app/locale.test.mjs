import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { createTranslator } from "next-intl";
import { localeDirection, normalizeLocale } from "./locale.ts";

const readMessages = async (locale) =>
  JSON.parse(await readFile(new URL(`./messages/${locale}.json`, import.meta.url), "utf8"));

test("only supported locale values control direction", () => {
  for (const [value, locale, direction] of [
    [undefined, "en", "ltr"], ["en", "en", "ltr"], ["ar", "ar", "rtl"], ["invalid", "en", "ltr"],
  ]) {
    assert.equal(normalizeLocale(value), locale);
    assert.equal(localeDirection(locale), direction);
  }
});

test("English and Arabic catalogs have identical keys and valid ICU messages", async () => {
  const en = await readMessages("en");
  const ar = await readMessages("ar");
  function keys(object, prefix = "") {
    return Object.entries(object).flatMap(([key, value]) => typeof value === "string"
      ? [prefix + key] : keys(value, prefix + key + ".")).sort();
  }
  assert.deepEqual(keys(ar), keys(en));
  for (const [locale, messages] of [["en", en], ["ar", ar]]) {
    const t = createTranslator({ locale, messages, onError: (error) => { throw error; } });
    for (const key of keys(messages)) {
      assert.ok(t(key, { feature: "Qaddem", origin: "http://localhost:3000", status: 503, role: "Engineer", company: "Synthetic Studio", from: "Wishlist", to: "Applied", stage: "Applied", number: 2, size: 5, count: 3, year: 2026, email: "owner@example.test" }).trim());
    }
  }
});
