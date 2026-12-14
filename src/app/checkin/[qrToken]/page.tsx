import { Suspense } from "react";
import { connection } from "next/server";
import {
  AlertCircle,
  Briefcase,
  CalendarCheck2,
  Clock,
  Loader2,
  MapPin,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { formatWibDate, formatWibTime } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { CheckinClient } from "./_components/CheckinClient";

async function CheckinContent({
  params,
}: {
  params: Promise<{ qrToken: string }>;
}) {
  await connection();
  const { qrToken } = await params;

  const slot = await prisma.interviewSlot.findUnique({
    where: { qrCheckinToken: qrToken },
    include: {
      project: {
        select: {
          code: true,
          title: true,
          location: true,
          tenant: { select: { name: true } },
        },
      },
      candidate: {
        select: {
          fullName: true,
          waProfileName: true,
          waPhone: true,
        },
      },
    },
  });

  if (!slot || !slot.candidate) {
    return (
      <main className="min-h-screen bg-[#faf8f5] flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white p-6 text-center space-y-3">
          <AlertCircle className="mx-auto h-10 w-10 text-rose-500" />
          <h1 className="text-lg font-bold text-slate-900">
            QR Check-In Tidak Valid
          </h1>
          <p className="text-sm text-slate-600">
            Token QR check-in ini tidak ditemukan atau jadwal sudah dibatalkan.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#faf8f5] text-slate-900 py-8 sm:py-10 px-4 sm:px-6">
      <div className="mx-auto w-full max-w-xl space-y-6">
        <div className="flex justify-center">
          <BrandLogo size="md" subtitle="Check-In Wawancara & Walk-In" />
        </div>

        <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-2xs space-y-5">
          <div className="space-y-1">
            <span className="inline-block rounded-md bg-[#faf8f5] border border-slate-200 px-2.5 py-0.5 font-mono text-xs font-bold text-slate-800">
              {slot.project.code}
            </span>
            <h1 className="text-xl font-bold text-slate-900">
              {slot.candidate.fullName || slot.candidate.waProfileName}
            </h1>
            <p className="text-sm text-slate-600">
              {slot.project.title} · {slot.project.tenant.name}
            </p>
          </div>

          <div className="rounded-xl bg-[#faf8f5] border border-slate-200/80 p-4 space-y-2.5 text-sm text-slate-700">
            <div className="flex items-center gap-2 font-semibold text-slate-900">
              <CalendarCheck2 className="h-4 w-4 text-emerald-700 shrink-0" />
              <span>{formatWibDate(slot.startTime)}</span>
            </div>
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-teal-700 shrink-0" />
              <span>
                {formatWibTime(slot.startTime)} – {formatWibTime(slot.endTime)} WIB
              </span>
            </div>
            {(slot.locationOrLink || slot.project.location) && (
              <div className="flex items-start gap-2">
                <MapPin className="h-4 w-4 text-slate-500 shrink-0 mt-0.5" />
                <span>{slot.locationOrLink || slot.project.location}</span>
              </div>
            )}
            {slot.interviewerName && (
              <div className="flex items-center gap-2">
                <Briefcase className="h-4 w-4 text-slate-500 shrink-0" />
                <span>Pewawancara: {slot.interviewerName}</span>
              </div>
            )}
          </div>

          <CheckinClient
            qrToken={qrToken}
            initialCheckedInAt={slot.checkedInAt?.toISOString() ?? null}
            initialAttendanceStatus={slot.attendanceStatus}
          />
        </section>
      </div>
    </main>
  );
}

export default function QrCheckinPage({
  params,
}: {
  params: Promise<{ qrToken: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#faf8f5] flex items-center justify-center p-6">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
        </main>
      }
    >
      <CheckinContent params={params} />
    </Suspense>
  );
}
