"use client";

import { useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { Languages, LogOut, Moon, ScanBarcode, Search, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Kbd } from "@/components/ui/kbd";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { setLocale } from "@/features/preferences/actions";
import { signOut } from "@/features/auth/actions";
import { locales } from "@/i18n/config";
import { OPEN_PALETTE_EVENT } from "./command-palette";
import { OPEN_SCAN_EVENT } from "./scan-handler";

type Props = { userName: string; userEmail: string; roleLabel: string };

export function Topbar({ userName, userEmail, roleLabel }: Props) {
  const t = useTranslations();
  const locale = useLocale();
  const { resolvedTheme, setTheme } = useTheme();
  const [, startTransition] = useTransition();
  const initials = (userName || userEmail).slice(0, 2).toUpperCase();

  return (
    <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b bg-background/85 px-3 backdrop-blur">
      <SidebarTrigger />
      <Separator orientation="vertical" className="mx-1 h-5" />
      <Button
        variant="outline"
        className="h-9 w-full max-w-sm justify-start gap-2 text-muted-foreground"
        onClick={() => window.dispatchEvent(new Event(OPEN_PALETTE_EVENT))}
      >
        <Search className="size-4" />
        <span className="flex-1 text-left">{t("shell.searchHint")}</span>
        <Kbd>Ctrl K</Kbd>
      </Button>
      <div className="ml-auto flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("scan.title")}
          onClick={() => window.dispatchEvent(new Event(OPEN_SCAN_EVENT))}
        >
          <ScanBarcode className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("shell.toggleTheme")}
          onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
        >
          <Sun className="size-4 dark:hidden" />
          <Moon className="hidden size-4 dark:block" />
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={t("shell.language")}>
              <Languages className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {locales.map((l) => (
              <DropdownMenuItem
                key={l}
                disabled={l === locale}
                onSelect={() => startTransition(() => setLocale(l))}
              >
                {l.toUpperCase()}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="rounded-full">
              <Avatar className="size-8">
                <AvatarFallback className="bg-accent text-xs text-accent-foreground">{initials}</AvatarFallback>
              </Avatar>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-56">
            <DropdownMenuLabel className="font-normal">
              <div className="font-medium">{userName || userEmail}</div>
              <div className="text-xs text-muted-foreground">{userEmail}</div>
              <div className="mt-1 text-xs text-primary">{roleLabel}</div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => startTransition(() => signOut())}>
              <LogOut className="size-4" />
              {t("auth.signOut")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
