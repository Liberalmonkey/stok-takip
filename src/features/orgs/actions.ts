"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/session";
import { createOrgSchema, type CreateOrgState } from "./schemas";

export async function createOrganization(
  _: CreateOrgState,
  formData: FormData,
): Promise<CreateOrgState> {
  await getCurrentUser();
  const parsed = createOrgSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", messageKey: "common.error" };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_organization", {
    p_name: parsed.data.name,
    p_slug: parsed.data.slug,
    p_industry: parsed.data.industry,
    p_currency: parsed.data.currency,
  });
  if (error || !data) return { status: "error", messageKey: "common.error" };

  redirect(`/${data.slug}`);
}
