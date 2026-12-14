import { redirect } from "next/navigation";
import { getAuthenticatedTenant } from "@/lib/auth";

/**
 * Resolves the authenticated Tenant for dashboard Server Components.
 * Redirects unauthenticated visitors to /login.
 */
export async function requireDashboardTenant() {
  const tenant = await getAuthenticatedTenant();
  if (!tenant) {
    redirect("/login");
  }
  return tenant;
}
