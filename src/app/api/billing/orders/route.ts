import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedTenant } from "@/lib/auth";
import { createCreditOrder, CREDIT_PLANS, type CreditPlanCode } from "@/lib/credits";
import { prisma } from "@/lib/prisma";

const CreateOrderSchema = z.object({
  planCode: z.enum(["PAYG_500", "PRO_1500", "ENTERPRISE_5000"]),
});

export async function GET() {
  const tenant = await getAuthenticatedTenant();
  if (!tenant) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const orders = await prisma.creditOrder.findMany({
    where: { tenantId: tenant.id },
    orderBy: { createdAt: "desc" },
    take: 25,
  });

  return NextResponse.json({ orders, plans: CREDIT_PLANS });
}

export async function POST(request: NextRequest) {
  const tenant = await getAuthenticatedTenant();
  if (!tenant) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = CreateOrderSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Paket kredit tidak valid.", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const order = await createCreditOrder({
    tenantId: tenant.id,
    planCode: parsed.data.planCode as CreditPlanCode,
  });

  return NextResponse.json({ ok: true, order }, { status: 201 });
}
