import type { Enums } from "@/types/database";

export type OrgRole = Enums<"org_role">;

export const PERMISSIONS = [
  "org.manage",
  "org.delete",
  "members.manage",
  "settings.manage",
  "audit.read",
  "catalog.read",
  "catalog.write",
  "stock.read",
  "stock.write",
  "purchasing.read",
  "purchasing.write",
  "sales.read",
  "sales.write",
  "finance.read",
  "finance.write",
  "reports.read",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const BUSINESS: Permission[] = [
  "catalog.read",
  "catalog.write",
  "stock.read",
  "stock.write",
  "purchasing.read",
  "purchasing.write",
  "sales.read",
  "sales.write",
  "finance.read",
  "finance.write",
  "reports.read",
];

/** Mirror of SQL `private.role_permissions`. Keep both in sync. */
export const ROLE_PERMISSIONS: Record<OrgRole, readonly Permission[]> = {
  owner: ["org.manage", "org.delete", "members.manage", "settings.manage", "audit.read", ...BUSINESS],
  admin: ["org.manage", "members.manage", "settings.manage", "audit.read", ...BUSINESS],
  manager: ["audit.read", ...BUSINESS],
  warehouse: ["catalog.read", "stock.read", "stock.write", "purchasing.read", "sales.read"],
  sales: ["catalog.read", "stock.read", "sales.read", "sales.write", "finance.read"],
  viewer: ["catalog.read", "stock.read", "purchasing.read", "sales.read", "finance.read", "reports.read"],
};

export function hasPermission(role: OrgRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}
