import type { FeatureFlags, FeatureKey } from "@/lib/features";
import type { Permission } from "@/lib/auth/permissions";

export type NavIcon =
  | "dashboard" | "package" | "folder" | "tag" | "ruler" | "layers"
  | "boxes" | "history" | "truck" | "clipboard" | "sliders" | "bell" | "barcode"
  | "factory" | "receipt" | "users" | "shopping" | "send" | "undo" | "file" | "wallet"
  | "chart" | "settings" | "building" | "shield" | "toggle" | "form" | "upload" | "scroll";

export type NavItem = {
  key: string; // message key under "nav"
  path: string; // relative to /[orgSlug]
  icon: NavIcon;
  perm?: Permission;
  feature?: FeatureKey;
};
export type NavGroup = { key: string | null; items: NavItem[]; feature?: FeatureKey };

export const NAV: NavGroup[] = [
  { key: null, items: [{ key: "dashboard", path: "", icon: "dashboard" }] },
  {
    key: "catalog",
    items: [
      { key: "products", path: "/products", icon: "package", perm: "catalog.read" },
      { key: "categories", path: "/categories", icon: "folder", perm: "catalog.read" },
      { key: "brands", path: "/brands", icon: "tag", perm: "catalog.read" },
      { key: "uoms", path: "/uoms", icon: "ruler", perm: "catalog.read" },
      { key: "boms", path: "/boms", icon: "layers", perm: "catalog.read", feature: "bom" },
    ],
  },
  {
    key: "inventory",
    items: [
      { key: "stockLevels", path: "/stock", icon: "boxes", perm: "stock.read" },
      { key: "movements", path: "/stock/movements", icon: "history", perm: "stock.read" },
      { key: "transfers", path: "/stock/transfers", icon: "truck", perm: "stock.read", feature: "multi_warehouse" },
      { key: "counts", path: "/stock/counts", icon: "clipboard", perm: "stock.read" },
      { key: "adjustments", path: "/stock/adjustments", icon: "sliders", perm: "stock.read" },
      { key: "alerts", path: "/stock/alerts", icon: "bell", perm: "stock.read" },
      { key: "lots", path: "/stock/lots", icon: "barcode", perm: "stock.read", feature: "lots" },
    ],
  },
  {
    key: "purchasing",
    feature: "purchasing",
    items: [
      { key: "suppliers", path: "/suppliers", icon: "factory", perm: "purchasing.read" },
      { key: "purchaseOrders", path: "/purchase-orders", icon: "receipt", perm: "purchasing.read" },
      { key: "receipts", path: "/receipts", icon: "boxes", perm: "purchasing.read" },
    ],
  },
  {
    key: "sales",
    feature: "sales",
    items: [
      { key: "customers", path: "/customers", icon: "users", perm: "sales.read" },
      { key: "salesOrders", path: "/sales-orders", icon: "shopping", perm: "sales.read" },
      { key: "shipments", path: "/shipments", icon: "send", perm: "sales.read" },
      { key: "returns", path: "/returns", icon: "undo", perm: "sales.read", feature: "returns_rma" },
    ],
  },
  {
    key: "finance",
    feature: "invoicing",
    items: [
      { key: "invoices", path: "/invoices", icon: "file", perm: "finance.read" },
      { key: "payments", path: "/payments", icon: "wallet", perm: "finance.read" },
    ],
  },
  { key: null, items: [{ key: "reports", path: "/reports", icon: "chart", perm: "reports.read" }] },
  {
    key: "settings",
    items: [
      { key: "organization", path: "/settings", icon: "building", perm: "settings.manage" },
      { key: "warehouses", path: "/settings/warehouses", icon: "boxes", perm: "settings.manage" },
      { key: "members", path: "/settings/members", icon: "shield", perm: "members.manage" },
      { key: "modules", path: "/settings/modules", icon: "toggle", perm: "settings.manage" },
      { key: "customFields", path: "/settings/custom-fields", icon: "form", perm: "settings.manage" },
      { key: "importExport", path: "/settings/import-export", icon: "upload", perm: "catalog.write" },
      { key: "auditLog", path: "/settings/audit", icon: "scroll", perm: "audit.read" },
    ],
  },
];

/** Filters navigation by role permissions and feature flags. */
export function buildNav(permissions: readonly Permission[], features: FeatureFlags): NavGroup[] {
  return NAV.filter((g) => !g.feature || features[g.feature])
    .map((g) => ({
      ...g,
      items: g.items.filter(
        (i) => (!i.perm || permissions.includes(i.perm)) && (!i.feature || features[i.feature]),
      ),
    }))
    .filter((g) => g.items.length > 0);
}
