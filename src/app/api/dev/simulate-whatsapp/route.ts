import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getPortalUrls } from "@/lib/domains";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import { processInboundWhatsAppMessage } from "@/lib/whatsapp-inbound";

const SimulateInboundSchema = z.object({
  tenantId: z.string().min(1, "Tenant wajib dipilih"),
  projectCode: z.string().min(1, "Kode proyek wajib dipilih"),
  waPhone: z.string().min(8, "Nomor WhatsApp minimal 8 digit"),
  waProfileName: z.string().trim().optional(),
  messageBody: z.string().trim().optional(),
});

/**
 * Returns real DB Tenants, Projects, and WhatsAppMessage logs for the local simulator.
 * Strictly disabled when MOCK_WHATSAPP=false.
 */
export async function GET(request: NextRequest) {
  if (!env.MOCK_WHATSAPP) {
    return NextResponse.json(
      { error: "WhatsApp simulator is disabled when MOCK_WHATSAPP=false." },
      { status: 403 }
    );
  }

  const [tenants, projects, messages, candidates] = await Promise.all([
    prisma.tenant.findMany({
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        name: true,
        slug: true,
        waPhoneNumberId: true,
        waDisplayNumber: true,
        creditBalance: true,
      },
    }),
    prisma.project.findMany({
      where: { status: "ACTIVE" },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        tenantId: true,
        code: true,
        title: true,
        location: true,
        requiredDocuments: true,
      },
    }),
    prisma.whatsAppMessage.findMany({
      orderBy: { createdAt: "desc" },
      take: 30,
      include: {
        tenant: { select: { name: true } },
        candidate: {
          select: {
            id: true,
            magicLinkToken: true,
            status: true,
            project: { select: { code: true } },
          },
        },
      },
    }),
    prisma.candidate.findMany({
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        id: true,
        waPhone: true,
        waProfileName: true,
        fullName: true,
        status: true,
        magicLinkToken: true,
        createdAt: true,
        project: { select: { code: true, title: true } },
      },
    }),
  ]);

  return NextResponse.json({
    tenants,
    projects,
    messages,
    candidates,
    appUrl: getPortalUrls(request.headers).apex,
  });
}

/**
 * Simulates an inbound WhatsApp message against real PostgreSQL records using the exact
 * same webhook pipeline as /api/webhooks/whatsapp. Strictly disabled when MOCK_WHATSAPP=false.
 */
export async function POST(request: NextRequest) {
  if (!env.MOCK_WHATSAPP) {
    return NextResponse.json(
      { error: "WhatsApp simulator is disabled when MOCK_WHATSAPP=false." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = SimulateInboundSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validasi gagal.", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const tenant = await prisma.tenant.findUnique({
    where: { id: parsed.data.tenantId },
  });

  if (!tenant) {
    return NextResponse.json(
      { error: "Tenant tidak ditemukan di database." },
      { status: 404 }
    );
  }

  const project = await prisma.project.findFirst({
    where: {
      tenantId: tenant.id,
      code: parsed.data.projectCode,
    },
  });

  if (!project) {
    return NextResponse.json(
      { error: `Project ${parsed.data.projectCode} tidak ditemukan untuk tenant ini.` },
      { status: 404 }
    );
  }

  const effectiveBody =
    parsed.data.messageBody && parsed.data.messageBody.length > 0
      ? parsed.data.messageBody
      : `Halo, saya ingin melamar posisi ${project.code}`;

  const result = await processInboundWhatsAppMessage({
    phoneNumberId: tenant.waPhoneNumberId,
    waPhone: parsed.data.waPhone,
    waProfileName: parsed.data.waProfileName || null,
    waMessageId: `sim_${crypto.randomUUID()}`,
    messageBody: effectiveBody,
    rawPayload: {
      simulated: true,
      tenantId: tenant.id,
      projectCode: project.code,
    },
    requestHeaders: request.headers,
  });

  return NextResponse.json({
    simulated: true,
    result,
  });
}
