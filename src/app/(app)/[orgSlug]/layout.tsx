import { getTranslations } from "next-intl/server";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/shell/app-sidebar";
import { CommandPalette } from "@/components/shell/command-palette";
import { ScanHandler } from "@/components/shell/scan-handler";
import { Topbar } from "@/components/shell/topbar";
import { buildNav } from "@/components/shell/nav-config";
import { getMyOrganizations, getOrgContext } from "@/lib/auth/session";

export default async function OrgLayout({ children, params }: LayoutProps<"/[orgSlug]">) {
  const { orgSlug } = await params;
  const [ctx, orgs, t] = await Promise.all([
    getOrgContext(orgSlug),
    getMyOrganizations(),
    getTranslations("roles"),
  ]);
  const nav = buildNav(ctx.permissions, ctx.features);

  return (
    <SidebarProvider>
      <AppSidebar
        orgSlug={orgSlug}
        nav={nav}
        currentOrgName={ctx.org.name}
        orgs={orgs.map(({ id, name, slug }) => ({ id, name, slug }))}
      />
      <SidebarInset className="min-w-0">
        <Topbar
          userName={ctx.user.fullName ?? ""}
          userEmail={ctx.user.email}
          roleLabel={t(ctx.role)}
        />
        <div className="flex-1 p-4 md:p-6">{children}</div>
      </SidebarInset>
      <CommandPalette orgSlug={orgSlug} orgId={ctx.org.id} nav={nav} />
      <ScanHandler orgSlug={orgSlug} orgId={ctx.org.id} canCreate={ctx.permissions.includes("catalog.write")} />
    </SidebarProvider>
  );
}
