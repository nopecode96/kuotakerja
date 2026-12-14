import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedTenant } from "@/lib/auth";
import { anonymizeExpiredCandidates } from "@/lib/pdp";
import { prisma } from "@/lib/prisma";

const PdpActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("UPDATE_POLICY"),
    pdpRetentionDays: z.number().int().min(30).max(3650),
    dedupWindowDays: z.number().int().min(0).max(365),
    lowCreditThreshold: z.number().int().min(0).max(10000),
  }),
  z.object({
    action: z.literal("RUN_RETENTION_CLEANUP"),
  }),
]);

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

  const parsed = PdpActionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Parameter kebijakan UU PDP tidak valid." },
      { status: 400 }
    );
  }

  if (parsed.data.action === "RUN_RETENTION_CLEANUP") {
    const res = await anonymizeExpiredCandidates(tenant.id);
    return NextResponse.json({ ok: true, ...res });
  }

  const updated = await prisma.tenant.update({
    where: { id: tenant.id },
    data: {
      pdpRetentionDays: parsed.data.pdpRetentionDays,
      dedupWindowDays: parsed.data.dedupWindowDays,
      lowCreditThreshold: parsed.data.lowCreditThreshold,
    },
    select: {
      pdpRetentionDays: true,
      dedupWindowDays: true,
      lowCreditThreshold: true,
    },
  });

  return NextResponse.json({ ok: true, policy: updated });
}
