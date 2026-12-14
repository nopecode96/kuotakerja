import { WhatsAppQueueStatus } from "@prisma/client";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import { normalizeWaPhone, sendWhatsAppText } from "@/lib/whatsapp";

export async function enqueueWhatsAppBatch(params: {
  tenantId: string;
  projectId?: string | null;
  campaignTag?: string;
  items: Array<{
    candidateId?: string | null;
    toPhone: string;
    body: string;
  }>;
}) {
  if (params.items.length === 0) return { queuedCount: 0 };

  const now = Date.now();
  const delayMs = env.WA_QUEUE_BATCH_DELAY_MS;

  await prisma.whatsAppDispatchQueue.createMany({
    data: params.items.map((item, idx) => ({
      tenantId: params.tenantId,
      projectId: params.projectId ?? null,
      candidateId: item.candidateId ?? null,
      toPhone: normalizeWaPhone(item.toPhone),
      body: item.body,
      campaignTag: params.campaignTag ?? null,
      status: WhatsAppQueueStatus.QUEUED,
      scheduledFor: new Date(now + idx * delayMs),
    })),
  });

  return { queuedCount: params.items.length };
}

/**
 * Drains queued WhatsApp messages sequentially with configurable rate-limit delay
 * so mass talent-pool broadcasts and notifications never burst the WA gateway.
 */
export async function processWhatsAppQueueBatch(params?: {
  tenantId?: string;
  limit?: number;
  ignoreScheduleWindow?: boolean;
}) {
  const limit = Math.min(Math.max(params?.limit ?? 20, 1), 100);
  const delayMs = env.WA_QUEUE_BATCH_DELAY_MS;
  const now = new Date();

  const dueItems = await prisma.whatsAppDispatchQueue.findMany({
    where: {
      ...(params?.tenantId ? { tenantId: params.tenantId } : {}),
      status: WhatsAppQueueStatus.QUEUED,
      ...(params?.ignoreScheduleWindow ? {} : { scheduledFor: { lte: now } }),
    },
    orderBy: [{ scheduledFor: "asc" }, { createdAt: "asc" }],
    take: limit,
    include: {
      tenant: {
        select: {
          id: true,
          name: true,
          waPhoneNumberId: true,
          waAccessToken: true,
        },
      },
    },
  });

  let sent = 0;
  let delivered = 0;
  let failed = 0;

  for (let i = 0; i < dueItems.length; i += 1) {
    const item = dueItems[i];
    const claimed = await prisma.whatsAppDispatchQueue.updateMany({
      where: { id: item.id, status: WhatsAppQueueStatus.QUEUED },
      data: {
        status: WhatsAppQueueStatus.PROCESSING,
        attempts: { increment: 1 },
      },
    });
    if (claimed.count === 0) continue;

    if (i > 0 && delayMs > 0) {
      await new Promise((r) => setTimeout(r, Math.min(delayMs, 500)));
    }

    const res = await sendWhatsAppText({
      tenant: item.tenant,
      candidateId: item.candidateId,
      toPhone: item.toPhone,
      body: item.body,
    });

    const finalStatus = !res.ok
      ? WhatsAppQueueStatus.FAILED
      : res.mocked
        ? WhatsAppQueueStatus.DELIVERED
        : WhatsAppQueueStatus.SENT;

    await prisma.whatsAppDispatchQueue.update({
      where: { id: item.id },
      data: {
        status: finalStatus,
        sentAt: res.ok ? new Date() : null,
        deliveredAt: finalStatus === WhatsAppQueueStatus.DELIVERED ? new Date() : null,
        failedReason: res.error ?? null,
        waMessageId: res.waMessageId,
      },
    });

    if (!res.ok) {
      failed += 1;
    } else if (finalStatus === WhatsAppQueueStatus.DELIVERED) {
      delivered += 1;
    } else {
      sent += 1;
    }
  }

  return {
    processed: sent + delivered + failed,
    sent,
    delivered,
    failed,
  };
}

export async function getWhatsAppQueueCounts(tenantId?: string) {
  const rows = await prisma.whatsAppDispatchQueue.groupBy({
    by: ["status"],
    where: tenantId ? { tenantId } : undefined,
    _count: { status: true },
  });

  const counts: Record<WhatsAppQueueStatus, number> = {
    QUEUED: 0,
    PROCESSING: 0,
    SENT: 0,
    DELIVERED: 0,
    FAILED: 0,
  };

  for (const row of rows) {
    counts[row.status] = row._count.status;
  }

  return counts;
}
