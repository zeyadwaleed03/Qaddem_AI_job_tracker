export const themeCookie = "qaddem-theme";
export const themes = ["light", "dark", "system"] as const;
export type Theme = typeof themes[number];

export function normalizeTheme(value: string | undefined): Theme {
  return value === "light" || value === "dark" ? value : "system";
}
