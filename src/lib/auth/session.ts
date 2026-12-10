import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { readFeatures } from "@/lib/features";
import { ROLE_PERMISSIONS } from "./permissions";

export type CurrentUser = { id: string; email: string; fullName: string | null };

/** Data Access Layer: verified user or redirect to /login. Deduped per request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", claims.sub)
    .maybeSingle();

  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : "",
    fullName: profile?.full_name ?? null,
  };
});

export const getMyOrganizations = cache(async () => {
  const user = await getCurrentUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("memberships")
    .select("role, organizations!inner(id, name, slug)")
    .eq("user_id", user.id)
    .eq("status", "active")
    .order("created_at");
  if (error) throw error;
  return data.map((m) => ({ role: m.role, ...m.organizations }));
});

/** Resolves the org from the URL slug for the current member, or 404. */
export const getOrgContext = cache(async (slug: string) => {
  const user = await getCurrentUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("memberships")
    .select("role, branch_ids, organizations!inner(*)")
    .eq("user_id", user.id)
    .eq("status", "active")
    .eq("organizations.slug", slug)
    .maybeSingle();
  if (error) throw error;
  if (!data) notFound();

  const org = data.organizations;
  return {
    user,
    org,
    role: data.role,
    branchIds: data.branch_ids,
    permissions: ROLE_PERMISSIONS[data.role],
    features: readFeatures(org.settings),
  };
});

export type OrgContext = Awaited<ReturnType<typeof getOrgContext>>;
