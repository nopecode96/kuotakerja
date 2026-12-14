import { Suspense } from "react";
import { headers } from "next/headers";
import { connection } from "next/server";
import { SlotStatus } from "@prisma/client";
import { AlertCircle, Clock, Loader2 } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getPortalUrls } from "@/lib/domains";
import { generateCheckinQrSvg } from "@/lib/qr";
import { formatStandardLocationLabel } from "@/lib/regions";
import { parseKnockoutQuestions } from "@/lib/screening";
import { ApplyWizard } from "./_components/ApplyWizard";
import type { ApplyDocumentItem, ApplyPayload } from "./_components/types";

async function loadApplyPageData(token: string) {
  const now = new Date();
  const candidate = await prisma.candidate.findUnique({
    where: { magicLinkToken: token },
    include: {
      tenant: {
        select: {
          id: true,
          name: true,
          waDisplayNumber: true,
        },
      },
      project: {
        select: {
          id: true,
          code: true,
          title: true,
          clientName: true,
          location: true,
          description: true,
          knockoutQuestions: true,
          requiredDocuments: true,
        },
      },
      documents: {
        orderBy: { createdAt: "asc" },
      },
      domicileProvince: { select: { name: true } },
      domicileRegency: { select: { name: true } },
      domicileDistrict: { select: { name: true } },
      preferredLocations: {
        select: {
          provinceId: true,
          regencyId: true,
          districtId: true,
          label: true,
        },
      },
      interviewSlot: true,
    },
  });

  if (!candidate) {
    return { status: "NOT_FOUND" as const };
  }

  if (
    candidate.magicLinkExpiresAt &&
    candidate.magicLinkExpiresAt.getTime() < now.getTime()
  ) {
    return { status: "EXPIRED" as const, agencyName: candidate.tenant.name };
  }

  const availableSlots = await prisma.interviewSlot.findMany({
    where: {
      projectId: candidate.projectId,
      status: SlotStatus.AVAILABLE,
      candidateId: null,
      startTime: { gt: now },
    },
    orderBy: { startTime: "asc" },
  });

  return { status: "OK" as const, candidate, availableSlots };
}

async function ApplyContent({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  await connection();
  const { token } = await params;

  const loaded = await loadApplyPageData(token);

  if (loaded.status === "NOT_FOUND") {
    return (
      <main className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-sm w-full rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xs space-y-3">
          <AlertCircle className="mx-auto h-10 w-10 text-rose-500" />
          <h1 className="text-lg font-bold text-slate-900">
            Tautan Tidak Ditemukan
          </h1>
          <p className="text-sm text-slate-600">
            Tautan pendaftaran ini tidak valid atau sudah tidak tersedia. Silakan kirim ulang pesan WhatsApp ke agensi untuk mendapatkan tautan baru.
          </p>
        </div>
      </main>
    );
  }

  if (loaded.status === "EXPIRED") {
    return (
      <main className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-sm w-full rounded-2xl border border-amber-200 bg-white p-6 text-center shadow-xs space-y-3">
          <Clock className="mx-auto h-10 w-10 text-amber-500" />
          <h1 className="text-lg font-bold text-slate-900">
            Tautan Sudah Kedaluwarsa
          </h1>
          <p className="text-sm text-slate-600">
            Masa berlaku tautan pendaftaran Anda telah berakhir. Silakan hubungi kembali WhatsApp {loaded.agencyName}.
          </p>
        </div>
      </main>
    );
  }

  const { candidate, availableSlots } = loaded;

  const payload: ApplyPayload = {
    token,
    candidate: {
      id: candidate.id,
      waPhone: candidate.waPhone,
      waProfileName: candidate.waProfileName,
      fullName: candidate.fullName,
      domicile: candidate.domicile,
      domicileProvinceId: candidate.domicileProvinceId,
      domicileRegencyId: candidate.domicileRegencyId,
      domicileDistrictId: candidate.domicileDistrictId,
      domicileLabel:
        formatStandardLocationLabel({
          districtName: candidate.domicileDistrict?.name,
          regencyName: candidate.domicileRegency?.name,
          provinceName: candidate.domicileProvince?.name,
        }) ||
        candidate.domicile ||
        null,
      preferredLocations: candidate.preferredLocations.map((loc) => ({
        provinceId: loc.provinceId,
        regencyId: loc.regencyId,
        districtId: loc.districtId,
        label: loc.label,
      })),
      status: candidate.status,
      pdpConsentAt: candidate.pdpConsentAt?.toISOString() ?? null,
      rejectionReason: candidate.rejectionReason,
      knockoutPassedAt: candidate.knockoutPassedAt?.toISOString() ?? null,
    },
    agency: {
      name: candidate.tenant.name,
      waDisplayNumber: candidate.tenant.waDisplayNumber,
    },
    project: {
      id: candidate.project.id,
      code: candidate.project.code,
      title: candidate.project.title,
      clientName: candidate.project.clientName,
      location: candidate.project.location,
      description: candidate.project.description,
      knockoutQuestions: parseKnockoutQuestions(
        candidate.project.knockoutQuestions
      ),
      requiredDocuments: candidate.project.requiredDocuments,
    },
    documents: candidate.documents.map((doc) => ({
      id: doc.id,
      type: doc.type,
      verificationStatus: doc.verificationStatus,
      isReadable: doc.isReadable,
      detectedType: doc.detectedType,
      typeMatches: doc.typeMatches,
      expiryDate: doc.expiryDate?.toISOString() ?? null,
      isExpired: doc.isExpired,
      extractedData:
        (doc.extractedData as ApplyDocumentItem["extractedData"]) ?? null,
      aiFailureReason: doc.aiFailureReason,
      verifiedAt: doc.verifiedAt?.toISOString() ?? null,
    })),
    interviewSlot: candidate.interviewSlot
      ? {
          id: candidate.interviewSlot.id,
          startTime: candidate.interviewSlot.startTime.toISOString(),
          endTime: candidate.interviewSlot.endTime.toISOString(),
          locationOrLink: candidate.interviewSlot.locationOrLink,
          interviewerName: candidate.interviewSlot.interviewerName,
          status: candidate.interviewSlot.status,
          bookedAt: candidate.interviewSlot.bookedAt?.toISOString() ?? null,
          attendanceStatus: candidate.interviewSlot.attendanceStatus,
          qrCheckinToken: candidate.interviewSlot.qrCheckinToken ?? null,
          checkedInAt: candidate.interviewSlot.checkedInAt?.toISOString() ?? null,
        }
      : null,
    availableSlots: availableSlots.map((slot) => ({
      id: slot.id,
      startTime: slot.startTime.toISOString(),
      endTime: slot.endTime.toISOString(),
      locationOrLink: slot.locationOrLink,
      interviewerName: slot.interviewerName,
    })),
  };

  const urls = getPortalUrls(await headers());
  const qrCheckinSvg = candidate.interviewSlot?.qrCheckinToken
    ? await generateCheckinQrSvg(
        `${urls.jobs}/checkin/${candidate.interviewSlot.qrCheckinToken}`
      )
    : null;

  return (
    <ApplyWizard
      initialData={payload}
      initialQrCheckinSvg={qrCheckinSvg}
      jobsBaseUrl={urls.jobs}
    />
  );
}

export default function ApplyPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
            <span>Memuat formulir pendaftaran...</span>
          </div>
        </main>
      }
    >
      <ApplyContent params={params} />
    </Suspense>
  );
}
