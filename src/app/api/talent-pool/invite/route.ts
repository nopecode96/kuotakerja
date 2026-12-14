import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedTenant } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildWaMeLink, sendWhatsAppText } from "@/lib/whatsapp";

const InviteTalentPoolSchema = z.object({
  candidateIds: z
    .array(z.string().min(1))
    .min(1, "Pilih minimal 1 kandidat untuk diundang."),
  targetProjectId: z.string().min(1, "Pilih proyek tujuan."),
  customMessage: z.string().trim().max(600).optional(),
});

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

  const parsed = InviteTalentPoolSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Data undangan tidak valid.", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const targetProject = await prisma.project.findFirst({
    where: {
      id: parsed.data.targetProjectId,
      tenantId: tenant.id,
    },
    include: {
      tenant: {
        select: {
          id: true,
          name: true,
          waPhoneNumberId: true,
          waDisplayNumber: true,
          waAccessToken: true,
        },
      },
    },
  });

  if (!targetProject) {
    return NextResponse.json(
      { error: "Proyek tujuan tidak ditemukan." },
      { status: 404 }
    );
  }

  const candidates = await prisma.candidate.findMany({
    where: {
      id: { in: parsed.data.candidateIds },
      tenantId: targetProject.tenantId,
    },
  });

  if (candidates.length === 0) {
    return NextResponse.json(
      { error: "Tidak ada kandidat valid yang ditemukan untuk tenant ini." },
      { status: 404 }
    );
  }

  const waMeLink = buildWaMeLink(
    targetProject.tenant.waDisplayNumber,
    targetProject.code
  );
  const invitedAtLabel = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date());

  const results: Array<{
    candidateId: string;
    waPhone: string;
    sent: boolean;
    mocked: boolean;
    error?: string;
  }> = [];

  for (const candidate of candidates) {
    const name = candidate.fullName || candidate.waProfileName || "Rekan";
    const body = parsed.data.customMessage
      ? `${parsed.data.customMessage}\n\nKode Lowongan: ${targetProject.code}\nDaftar cepat: ${waMeLink}`
      : [
          `Halo *${name}*, kami dari *${targetProject.tenant.name}* melihat profil Anda di Talent Pool kami.`,
          "",
          `Saat ini kami membuka lowongan prioritas untuk posisi *${targetProject.title}*${targetProject.location ? ` (${targetProject.location})` : ""} dengan kode *${targetProject.code}*.`,
          "",
          `Jika berminat, silakan balas pesan dengan kode *${targetProject.code}* atau klik tautan berikut:`,
          waMeLink,
        ].join("\n");

    const waResult = await sendWhatsAppText({
      tenant: targetProject.tenant,
      candidateId: candidate.id,
      toPhone: candidate.waPhone,
      body,
    });

    const noteLine = `[Diundang ke ${targetProject.code} pada ${invitedAtLabel} WIB]`;
    const nextNotes = candidate.talentPoolNotes
      ? `${candidate.talentPoolNotes}\n${noteLine}`
      : noteLine;

    await prisma.candidate.update({
      where: { id: candidate.id },
      data: {
        talentPoolNotes: nextNotes,
      },
    });

    results.push({
      candidateId: candidate.id,
      waPhone: candidate.waPhone,
      sent: waResult.ok,
      mocked: waResult.mocked,
      ...(waResult.error ? { error: waResult.error } : {}),
    });
  }

  return NextResponse.json({
    invitedCount: results.filter((r) => r.sent).length,
    targetProjectCode: targetProject.code,
    results,
  });
}
