"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel,
  SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarRail,
} from "@/components/ui/sidebar";
import type { NavGroup } from "./nav-config";
import { NAV_ICONS } from "./nav-icons";
import { OrgSwitcher, type OrgOption } from "./org-switcher";

type Props = { orgSlug: string; nav: NavGroup[]; orgs: OrgOption[]; currentOrgName: string };

export function AppSidebar({ orgSlug, nav, orgs, currentOrgName }: Props) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const base = `/${orgSlug}`;
  // Longest matching path wins, so /stock does not stay active on /stock/counts.
  const activeKey = nav
    .flatMap((g) => g.items)
    .filter((i) => {
      const href = base + i.path;
      return pathname === href || (i.path !== "" && pathname.startsWith(href + "/"));
    })
    .sort((a, b) => b.path.length - a.path.length)[0]?.key;

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <OrgSwitcher orgs={orgs} currentSlug={orgSlug} currentName={currentOrgName} />
      </SidebarHeader>
      <SidebarContent>
        {nav.map((group, gi) => (
          <SidebarGroup key={group.key ?? `g${gi}`}>
            {group.key && <SidebarGroupLabel>{t(group.key as never)}</SidebarGroupLabel>}
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => {
                  const href = base + item.path;
                  const active = item.key === activeKey;
                  const Icon = NAV_ICONS[item.icon];
                  const label = t(item.key as never);
                  return (
                    <SidebarMenuItem key={item.key}>
                      <SidebarMenuButton asChild isActive={active} tooltip={label}>
                        <Link href={href}>
                          <Icon />
                          <span>{label}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter />
      <SidebarRail />
    </Sidebar>
  );
}
