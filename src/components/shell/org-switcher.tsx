"use client";

import Link from "next/link";
import { Check, ChevronsUpDown, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";

export type OrgOption = { id: string; name: string; slug: string };

export function OrgSwitcher({
  orgs, currentSlug, currentName,
}: { orgs: OrgOption[]; currentSlug: string; currentName: string }) {
  const t = useTranslations();
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton size="lg" aria-label={t("shell.switchOrg")}>
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary font-heading text-sm font-semibold text-primary-foreground">
                {currentName.slice(0, 1).toUpperCase()}
              </div>
              <div className="grid flex-1 text-left leading-tight">
                <span className="truncate font-heading font-medium">{currentName}</span>
                <span className="truncate text-xs text-muted-foreground">{t("common.appName")}</span>
              </div>
              <ChevronsUpDown className="ml-auto size-4" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="min-w-56">
            <DropdownMenuLabel>{t("onboarding.selectOrg")}</DropdownMenuLabel>
            {orgs.map((o) => (
              <DropdownMenuItem key={o.id} asChild>
                <Link href={`/${o.slug}`}>
                  <span className="truncate">{o.name}</span>
                  {o.slug === currentSlug && <Check className="ml-auto size-4" />}
                </Link>
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/onboarding">
                <Plus className="size-4" />
                {t("onboarding.newOrg")}
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
