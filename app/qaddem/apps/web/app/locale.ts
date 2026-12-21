export const localeCookie = "qaddem-locale";
export type Locale = "en" | "ar";

export function normalizeLocale(value: string | undefined): Locale {
  return value === "ar" ? "ar" : "en";
}

export function localeDirection(locale: Locale) {
  return locale === "ar" ? "rtl" : "ltr";
}
