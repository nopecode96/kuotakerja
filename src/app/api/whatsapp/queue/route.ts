import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedTenant } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  getWhatsAppQueueCounts,
  processWhatsAppQueueBatch,
} from "@/lib/whatsapp-queue";

export async function GET() {
  const tenant = await getAuthenticatedTenant();
  if (!tenant) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [counts, recent] = await Promise.all([
    getWhatsAppQueueCounts(tenant.id),
    prisma.whatsAppDispatchQueue.findMany({
      where: { tenantId: tenant.id },
      orderBy: { createdAt: "desc" },
      take: 25,
      select: {
        id: true,
        toPhone: true,
        campaignTag: true,
        status: true,
        attempts: true,
        scheduledFor: true,
        sentAt: true,
        deliveredAt: true,
        failedReason: true,
        createdAt: true,
      },
    }),
  ]);

  return NextResponse.json({ counts, recent });
}

export async function POST(request: NextRequest) {
  const tenant = await getAuthenticatedTenant();
  if (!tenant) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let limit = 25;
  try {
    const body = (await request.json().catch(() => ({}))) as {
      limit?: number;
    };
    if (typeof body.limit === "number" && body.limit > 0) {
      limit = Math.min(body.limit, 50);
    }
  } catch {
    // default limit
  }

  const result = await processWhatsAppQueueBatch({
    tenantId: tenant.id,
    limit,
    ignoreScheduleWindow: true,
  });

  const counts = await getWhatsAppQueueCounts(tenant.id);
  return NextResponse.json({ ok: true, result, counts });
}
