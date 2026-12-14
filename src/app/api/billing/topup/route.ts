import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedTenant } from "@/lib/auth";
import { TenantNotFoundError, topUpCredits } from "@/lib/credits";

const TopUpSchema = z.object({
  tenantId: z.string().min(1).optional(),
  planCode: z.enum(["PAYG_500", "PRO_1500"]),
  idempotencyKey: z.string().min(1).optional(),
});

const PLANS = {
  PAYG_500: {
    amount: 500,
    expiresInMonths: 3,
    description: "Top-up Paket PAYG 500 Kredit (Masa berlaku 3 bulan)",
  },
  PRO_1500: {
    amount: 1500,
    expiresInMonths: 12,
    description: "Top-up Paket PRO 1.500 Kredit",
  },
} as const;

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

  const parsed = TopUpSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Data top-up tidak valid.", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  if (parsed.data.tenantId && parsed.data.tenantId !== tenant.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const plan = PLANS[parsed.data.planCode];
  const expiresAt = new Date();
  expiresAt.setMonth(expiresAt.getMonth() + plan.expiresInMonths);

  const idempotencyKey =
    parsed.data.idempotencyKey ??
    `topup:${tenant.id}:${parsed.data.planCode}:${crypto.randomUUID()}`;

  try {
    const result = await topUpCredits({
      tenantId: tenant.id,
      amount: plan.amount,
      expiresAt,
      description: plan.description,
      idempotencyKey,
    });

    return NextResponse.json({
      ok: true,
      planCode: parsed.data.planCode,
      amount: plan.amount,
      balanceAfter: result.balanceAfter,
      ledgerId: result.ledger.id,
      alreadyProcessed: result.alreadyProcessed,
    });
  } catch (error) {
    if (error instanceof TenantNotFoundError) {
      return NextResponse.json(
        { error: "Tenant tidak ditemukan." },
        { status: 404 }
      );
    }
    throw error;
  }
}
