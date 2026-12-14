import { NextResponse } from "next/server";
import { getAuthenticatedTenant } from "@/lib/auth";

export async function GET() {
  const tenant = await getAuthenticatedTenant();
  if (!tenant) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json({
    tenant: {
      id: tenant.id,
      name: tenant.name,
      slug: tenant.slug,
      email: tenant.email,
      waPhoneNumberId: tenant.waPhoneNumberId,
      waDisplayNumber: tenant.waDisplayNumber,
      creditBalance: tenant.creditBalance,
    },
  });
}
