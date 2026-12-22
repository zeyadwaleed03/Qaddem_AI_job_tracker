"use client";

import { Moon, Sun } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { useTheme } from "./theme-provider";

const systemQuery = "(prefers-color-scheme: dark)";

function subscribeToSystemTheme(callback: () => void) {
  const media = window.matchMedia(systemQuery);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const t = useTranslations("appearance");
  const { theme, changeTheme } = useTheme();
  const systemDark = useSyncExternalStore(subscribeToSystemTheme,
    () => window.matchMedia(systemQuery).matches, () => false);
  const dark = theme === "dark" || (theme === "system" && systemDark);

  if (compact) {
    return (
      <Button type="button" variant="ghost" size="icon" className="theme-toggle"
        aria-label={t(dark ? "switchLight" : "switchDark")}
        title={t(dark ? "switchLight" : "switchDark")}
        onClick={() => changeTheme(dark ? "light" : "dark")}>
        {dark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
      </Button>
    );
  }

  return (
    <div role="group" aria-label={t("theme")} className="inline-flex gap-1 rounded-dialog border border-border bg-surface p-1">
      <Button type="button" variant={dark ? "ghost" : "secondary"} aria-pressed={!dark} onClick={() => changeTheme("light")}>
        <Sun aria-hidden="true" />{t("light")}
      </Button>
      <Button type="button" variant={dark ? "secondary" : "ghost"} aria-pressed={dark} onClick={() => changeTheme("dark")}>
        <Moon aria-hidden="true" />{t("dark")}
      </Button>
    </div>
  );
}
