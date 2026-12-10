import "server-only";
import { notFound } from "next/navigation";
import type { Permission } from "./permissions";
import { getOrgContext } from "./session";

/** Loads the org context and 404s when the member lacks the permission (hides the page's existence). */
export async function requirePermission(orgSlug: string, perm: Permission) {
  const ctx = await getOrgContext(orgSlug);
  if (!ctx.permissions.includes(perm)) notFound();
  return ctx;
}
