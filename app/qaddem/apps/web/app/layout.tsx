import type { ReactNode } from "react";
import { cookies } from "next/headers";
import "@fontsource/ibm-plex-sans/latin-400.css";
import "@fontsource/ibm-plex-sans/latin-600.css";
import "@fontsource/source-serif-4/latin-600.css";
import "@fontsource/ibm-plex-sans-arabic/arabic-400.css";
import "@fontsource/ibm-plex-sans-arabic/arabic-600.css";
import "@fontsource/noto-naskh-arabic/arabic-600.css";
import "./styles.css";
import { LocaleProvider } from "./i18n-provider";
import { localeCookie, localeDirection, normalizeLocale } from "./locale";
import { ThemeProvider } from "./theme-provider";
import { normalizeTheme, themeCookie } from "./theme";
import { Providers } from "./providers";
import en from "./messages/en.json";
import ar from "./messages/ar.json";

async function currentLocale() {
  return normalizeLocale((await cookies()).get(localeCookie)?.value);
}

export async function generateMetadata() {
  return { title: (await currentLocale()) === "ar" ? ar.metaTitle : en.metaTitle };
}

export default async function Layout({ children }: { children: ReactNode }) {
  const locale = await currentLocale();
  const theme = normalizeTheme((await cookies()).get(themeCookie)?.value);
  return (
    <html lang={locale} dir={localeDirection(locale)} data-theme={theme}>
      <body><LocaleProvider initialLocale={locale}><ThemeProvider initialTheme={theme}><Providers>{children}</Providers></ThemeProvider></LocaleProvider></body>
    </html>
  );
}
