import { redirect } from "next/navigation";
import { getMyOrganizations } from "@/lib/auth/session";

export default async function RootPage() {
  const orgs = await getMyOrganizations();
  redirect(orgs.length > 0 ? `/${orgs[0].slug}` : "/onboarding");
}
