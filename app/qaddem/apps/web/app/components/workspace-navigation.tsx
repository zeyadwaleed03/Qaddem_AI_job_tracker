"use client";

import { ChevronDown, LogOut, Menu, Settings, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { DestinationIcon } from "./destination-icon";

const primaryLinks = ["applications", "documents", "discovery"] as const;
const secondaryLinks = ["dashboard", "ai-coach", "notifications"] as const;
type Destination = typeof primaryLinks[number] | typeof secondaryLinks[number];

export type WorkspaceAccount = { email: string; signingOut: boolean; signOut: () => void };

export function WorkspaceNavigation({ account }: { account: WorkspaceAccount }) {
  const t = useTranslations();
  const pathname = usePathname();
  const active = (path: string) => pathname === "/" + path || pathname.startsWith("/" + path + "/");
  const label = (path: Destination) => path === "dashboard" ? t("dashboard") : path === "documents" ? t("navigation.documents") : t(`features.${path}.title`);
  function menuLink(path: Destination) {
    return <DropdownMenuItem key={path} asChild>
      <Link href={"/" + path} aria-current={active(path) ? "page" : undefined}><DestinationIcon path={path} />{label(path)}</Link>
    </DropdownMenuItem>;
  }

  return <>
    <nav className="workspace-nav hidden min-w-0 items-center gap-1 xl:flex" aria-label={t("workspace")}>
      {primaryLinks.map(path => <Link key={path} href={"/" + path} data-slot="navigation-link"
        className={cn("nav-link", active(path) && "is-active")} aria-current={active(path) ? "page" : undefined}><DestinationIcon path={path} />{label(path)}</Link>)}
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button variant="ghost" className={cn("nav-link", secondaryLinks.some(active) && "is-active")}>
          {t("navigation.more")} <ChevronDown className="size-3.5" aria-hidden="true" />
        </Button></DropdownMenuTrigger>
        <DropdownMenuContent align="start" sideOffset={12} className="min-w-44">
          {secondaryLinks.map(menuLink)}
        </DropdownMenuContent>
      </DropdownMenu>
    </nav>
    <div className="ms-auto xl:hidden">
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={t("navigation.menu")}>
          <Menu aria-hidden="true" />
        </Button></DropdownMenuTrigger>
        <DropdownMenuContent align="start" sideOffset={12} className="min-w-52">
          <DropdownMenuLabel>{t("workspace")}</DropdownMenuLabel>
          {primaryLinks.map(menuLink)}
          <DropdownMenuSeparator />
          {secondaryLinks.map(menuLink)}
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="max-w-56 break-all font-normal text-muted"><bdi>{account.email}</bdi></DropdownMenuLabel>
          <DropdownMenuItem asChild><Link href="/settings" aria-current={active("settings") ? "page" : undefined}><Settings aria-hidden="true" />{t("settings")}</Link></DropdownMenuItem>
          <DropdownMenuItem disabled={account.signingOut} onSelect={account.signOut}><LogOut aria-hidden="true" />{t("signOut")}</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
    <div className="ms-auto hidden items-center xl:flex">
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="account-trigger" aria-label={t("navigation.account")}>
          <span className="grid size-8 place-items-center rounded-full border border-border bg-selection text-ink"><UserRound className="size-4" aria-hidden="true" /></span>
        </Button></DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={12} className="min-w-56 max-w-[calc(100vw-2rem)]">
          <DropdownMenuLabel className="break-all font-normal text-muted"><bdi>{account.email}</bdi></DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild><Link href="/settings" aria-current={active("settings") ? "page" : undefined}><Settings aria-hidden="true" />{t("settings")}</Link></DropdownMenuItem>
          <DropdownMenuItem disabled={account.signingOut} onSelect={account.signOut}><LogOut aria-hidden="true" />{t("signOut")}</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  </>;
}
