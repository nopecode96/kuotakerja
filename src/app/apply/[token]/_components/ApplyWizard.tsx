"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import {
  Briefcase,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  QrCode,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  XCircle,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { DocumentStep } from "./DocumentStep";
import { KnockoutStep } from "./KnockoutStep";
import { ScheduleStep } from "./ScheduleStep";
import { StepProgress } from "./StepProgress";
import type { ApplyDocumentItem, ApplyPayload, ApplySlotItem } from "./types";

type ApplyWizardProps = {
  initialData: ApplyPayload;
  initialQrCheckinSvg?: string | null;
  jobsBaseUrl?: string;
};

function formatDateTimeWib(iso: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(iso));
}

function formatTimeOnlyWib(iso: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
}

export function ApplyWizard({
  initialData,
  initialQrCheckinSvg = null,
  jobsBaseUrl = "",
}: ApplyWizardProps) {
  const [data, setData] = useState<ApplyPayload>(initialData);
  const [forceScheduleStep, setForceScheduleStep] = useState(false);
  const [qrSvg, setQrSvg] = useState<string | null>(initialQrCheckinSvg);
  const [attendanceUpdating, setAttendanceUpdating] = useState(false);
  const [attendanceMessage, setAttendanceMessage] = useState<string | null>(null);

  const qrToken = data.interviewSlot?.qrCheckinToken ?? null;
  const checkinPath = qrToken ? `/checkin/${qrToken}` : null;
  const checkinFullUrl =
    qrToken && jobsBaseUrl ? `${jobsBaseUrl}/checkin/${qrToken}` : checkinPath;

  useEffect(() => {
    if (!checkinFullUrl || qrSvg) return;
    let active = true;
    QRCode.toString(checkinFullUrl, {
      type: "svg",
      width: 200,
      margin: 1,
      color: { dark: "#0f172a", light: "#ffffff" },
    })
      .then((svg) => {
        if (active) setQrSvg(svg);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [checkinFullUrl, qrSvg]);

  async function handleAttendanceDecision(
    decision: "HADIR" | "RESCHEDULE" | "BATAL"
  ) {
    setAttendanceUpdating(true);
    setAttendanceMessage(null);
    try {
      const res = await fetch(`/api/apply/${data.token}/attendance`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        attendanceStatus?: NonNullable<ApplySlotItem["attendanceStatus"]>;
        slotReleased?: boolean;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setAttendanceMessage(json.error || "Gagal memperbarui kehadiran.");
        return;
      }

      if (json.slotReleased) {
        setAttendanceMessage(
          "Jadwal dibatalkan dan slot dilepas. Anda dapat memilih jadwal lain bila diperlukan."
        );
        await handleRefreshSlots();
        setForceScheduleStep(true);
        setQrSvg(null);
        return;
      }

      setData((prev) => ({
        ...prev,
        interviewSlot: prev.interviewSlot
          ? {
              ...prev.interviewSlot,
              attendanceStatus: json.attendanceStatus,
            }
          : null,
      }));
      setAttendanceMessage(
        decision === "HADIR"
          ? "Kehadiran dikonfirmasi (HADIR). Tunjukkan QR Check-in saat tiba."
          : "Permintaan reschedule telah dikirim ke tim rekrutmen."
      );
    } finally {
      setAttendanceUpdating(false);
    }
  }

  const status = data.candidate.status;

  let currentStep: 1 | 2 | 3 | 4 = 1;
  if (status === "INTERVIEW_SCHEDULED" && data.interviewSlot) {
    currentStep = 4;
  } else if (status === "VERIFIED" || forceScheduleStep) {
    currentStep = 3;
  } else if (
    status === "PENDING_DOCUMENTS" ||
    status === "DOCUMENTS_FAILED"
  ) {
    currentStep = 2;
  }

  function handleKnockoutPassed(fullName: string) {
    setData((prev) => ({
      ...prev,
      candidate: {
        ...prev.candidate,
        fullName,
        status: "PENDING_DOCUMENTS",
      },
    }));
  }

  function handleKnockoutFailed(reason: string) {
    setData((prev) => ({
      ...prev,
      candidate: {
        ...prev.candidate,
        status: "KNOCKOUT_FAILED",
        rejectionReason: reason,
      },
    }));
  }

  function handleDocumentUpdated(
    updatedDoc: ApplyDocumentItem,
    allVerified: boolean
  ) {
    setData((prev) => {
      const filtered = prev.documents.filter((d) => d.type !== updatedDoc.type);
      const nextDocs = [...filtered, updatedDoc];
      return {
        ...prev,
        documents: nextDocs,
        candidate: {
          ...prev.candidate,
          status: allVerified ? "VERIFIED" : "DOCUMENTS_FAILED",
        },
      };
    });
  }

  async function handleRefreshSlots() {
    const res = await fetch(`/api/apply/${data.token}`);
    if (!res.ok) return;
    const fresh = (await res.json()) as Omit<ApplyPayload, "token">;
    setData((prev) => ({
      ...prev,
      availableSlots: fresh.availableSlots,
      interviewSlot: fresh.interviewSlot,
      candidate: fresh.candidate,
    }));
  }

  function handleSlotBooked(slot: ApplySlotItem) {
    setData((prev) => ({
      ...prev,
      candidate: {
        ...prev.candidate,
        status: "INTERVIEW_SCHEDULED",
      },
      interviewSlot: slot,
    }));
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto w-full max-w-xl sm:max-w-2xl px-4 sm:px-6 py-6 sm:py-8 pb-12 space-y-5">
        {/* Header Card */}
        <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-blue-700">
            <Briefcase className="h-4 w-4" />
            <span>{data.agency.name}</span>
          </div>
          <h1 className="mt-1 text-xl font-bold text-slate-900 leading-snug">
            {data.project.title}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-slate-600">
            <span className="rounded-md bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-semibold text-slate-700">
              {data.project.code}
            </span>
            {data.project.location && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-4 w-4 text-slate-400" />
                {data.project.location}
              </span>
            )}
          </div>
        </header>

        {/* Knockout Rejection Screen */}
        {status === "KNOCKOUT_FAILED" ? (
          <div className="rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-xs space-y-3">
            <XCircle className="mx-auto h-12 w-12 text-rose-500" />
            <h2 className="text-lg font-bold text-slate-900">
              Terima Kasih Telah Melamar
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              {data.candidate.rejectionReason ||
                "Mohon maaf, kualifikasi Anda saat ini belum memenuhi persyaratan mutlak untuk posisi ini."}
            </p>
            <p className="text-xs text-slate-400 pt-2">
              Data Anda tetap kami simpan apabila ada lowongan lain yang sesuai di {data.agency.name}.
            </p>
          </div>
        ) : (
          <>
            <StepProgress currentStep={currentStep} />

            {currentStep === 1 && (
              <KnockoutStep
                token={data.token}
                initialFullName={
                  data.candidate.fullName ?? data.candidate.waProfileName
                }
                initialDomicile={data.candidate.domicile}
                initialDomicileProvinceId={data.candidate.domicileProvinceId}
                initialDomicileRegencyId={data.candidate.domicileRegencyId}
                initialDomicileDistrictId={data.candidate.domicileDistrictId}
                initialDomicileLabel={data.candidate.domicileLabel}
                initialPreferredLocations={data.candidate.preferredLocations}
                questions={data.project.knockoutQuestions}
                onPassed={handleKnockoutPassed}
                onFailed={handleKnockoutFailed}
              />
            )}

            {currentStep === 2 && (
              <DocumentStep
                token={data.token}
                requiredDocuments={data.project.requiredDocuments}
                documents={data.documents}
                onDocumentUpdated={handleDocumentUpdated}
                onContinueToSchedule={() => setForceScheduleStep(true)}
              />
            )}

            {currentStep === 3 && (
              <ScheduleStep
                token={data.token}
                availableSlots={data.availableSlots}
                onBooked={handleSlotBooked}
                onRefreshSlots={handleRefreshSlots}
              />
            )}

            {currentStep === 4 && data.interviewSlot && (
              <div className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-xs space-y-4">
                <div className="text-center space-y-2">
                  <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
                  <h2 className="text-lg font-bold text-slate-900">
                    Jadwal Interview Terkonfirmasi
                  </h2>
                  <p className="text-sm text-slate-600">
                    Selamat{data.candidate.fullName ? ` ${data.candidate.fullName}` : ""}! Detail jadwal telah dikirim ke WhatsApp Anda ({data.candidate.waPhone}).
                  </p>
                </div>

                <div className="rounded-xl bg-emerald-50 border border-emerald-100 p-4 space-y-2.5 text-sm">
                  <div className="flex items-center gap-2 font-semibold text-emerald-950">
                    <CalendarCheck2 className="h-4 w-4 text-emerald-700 shrink-0" />
                    <span>{formatDateTimeWib(data.interviewSlot.startTime)}</span>
                  </div>
                  <div className="flex items-center gap-2 font-medium text-emerald-900">
                    <Clock className="h-4 w-4 text-emerald-700 shrink-0" />
                    <span>
                      {formatTimeOnlyWib(data.interviewSlot.startTime)} –{" "}
                      {formatTimeOnlyWib(data.interviewSlot.endTime)} WIB
                    </span>
                  </div>
                  {data.interviewSlot.locationOrLink && (
                    <div className="flex items-start gap-2 text-emerald-900">
                      <MapPin className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
                      <span>{data.interviewSlot.locationOrLink}</span>
                    </div>
                  )}
                  {data.interviewSlot.interviewerName && (
                    <div className="flex items-center gap-2 text-emerald-900">
                      <UserCheck className="h-4 w-4 text-emerald-700 shrink-0" />
                      <span>
                        Pewawancara: {data.interviewSlot.interviewerName}
                      </span>
                    </div>
                  )}
                </div>

                <p className="text-xs text-center text-slate-500">
                  Harap hadir 15 menit lebih awal dan membawa dokumen asli saat interview.
                </p>

                {/* QR Check-In Card */}
                {qrToken && (
                  <div className="rounded-xl border border-slate-200 bg-[#faf8f5] p-4 text-center space-y-3">
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                      <QrCode className="h-4 w-4 text-emerald-700" />
                      QR Check-In Lokasi Interview / Walk-In
                    </div>
                    {qrSvg && (
                      <div
                        className="mx-auto inline-block rounded-xl border border-slate-200 bg-white p-2.5"
                        dangerouslySetInnerHTML={{ __html: qrSvg }}
                      />
                    )}
                    <div className="text-xs text-slate-600">
                      Status Kehadiran:{" "}
                      <span className="font-bold text-emerald-800">
                        {data.interviewSlot.attendanceStatus ?? "CONFIRMED"}
                      </span>
                    </div>
                    {checkinPath && (
                      <Link
                        href={checkinPath}
                        target="_blank"
                        className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Buka Halaman Check-In QR
                      </Link>
                    )}
                  </div>
                )}

                {/* Konfirmasi Kehadiran Buttons */}
                {data.interviewSlot.attendanceStatus !== "ATTENDED" && (
                  <div className="space-y-2 border-t border-slate-100 pt-3">
                    <p className="text-xs font-semibold text-slate-700 text-center">
                      Konfirmasi Kehadiran Interview
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        disabled={attendanceUpdating}
                        onClick={() => handleAttendanceDecision("HADIR")}
                        className="min-h-[44px] rounded-xl bg-emerald-600 px-2.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        {attendanceUpdating ? (
                          <Loader2 className="mx-auto h-4 w-4 animate-spin" />
                        ) : (
                          "HADIR"
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={attendanceUpdating}
                        onClick={() => handleAttendanceDecision("RESCHEDULE")}
                        className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        RESCHEDULE
                      </button>
                      <button
                        type="button"
                        disabled={attendanceUpdating}
                        onClick={() => handleAttendanceDecision("BATAL")}
                        className="min-h-[44px] rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                      >
                        BATAL
                      </button>
                    </div>
                    {attendanceMessage && (
                      <p className="text-xs text-center font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                        {attendanceMessage}
                      </p>
                    )}
                  </div>
                )}

                {data.candidate.pdpConsentAt && (
                  <div className="flex items-center justify-center gap-1.5 text-xs text-slate-500">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Persetujuan Data UU PDP Tercatat</span>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        <footer className="pt-2 flex items-center justify-center">
          <BrandLogo size="sm" />
        </footer>
      </div>
    </div>
  );
}
