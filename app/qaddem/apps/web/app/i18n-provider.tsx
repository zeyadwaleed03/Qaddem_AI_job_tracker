"use client";

import { Direction } from "radix-ui";
import { NextIntlClientProvider } from "next-intl";
import { createContext, useContext, useState, type ReactNode } from "react";
import { localeCookie, localeDirection, type Locale } from "./locale";
import en from "./messages/en.json";
import ar from "./messages/ar.json";

const messages = { en, ar };
const LocaleContext = createContext<(locale: Locale) => void>(() => {});

export function LocaleProvider({ initialLocale, children }: { initialLocale: Locale; children: ReactNode }) {
  const [locale, setLocale] = useState(initialLocale);
  function changeLocale(next: Locale) {
    document.cookie = `${localeCookie}=${next}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
    document.documentElement.lang = next;
    document.documentElement.dir = localeDirection(next);
    document.title = messages[next].metaTitle;
    setLocale(next);
  }

  return <LocaleContext.Provider value={changeLocale}>
    <NextIntlClientProvider locale={locale} messages={messages[locale]} timeZone="UTC">
      <Direction.Provider dir={localeDirection(locale)}>{children}</Direction.Provider>
    </NextIntlClientProvider>
  </LocaleContext.Provider>;
}

export function useChangeLocale() {
  return useContext(LocaleContext);
}
