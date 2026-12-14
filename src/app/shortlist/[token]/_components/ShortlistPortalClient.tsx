"use client";

import { useState } from "react";
import type {
  AttendanceStatus,
  CandidateStatus,
  DocumentType,
} from "@prisma/client";
import {
  CalendarCheck2,
  CheckCircle2,
  Loader2,
  MapPin,
  ShieldCheck,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import {
  CANDIDATE_STATUS_META,
  formatWibDate,
  formatWibDateTimeShort,
  formatWibTime,
} from "@/lib/format";
import { LOCATION_MATCH_BADGE } from "@/lib/location-badges";
import type { LocationMatchResult } from "@/lib/regions";

export type ShortlistPortalCandidate = {
  id: string;
  fullName: string | null;
  waProfileName: string | null;
  maskedPhone: string;
  maskedNik: string | null;
  domicileLabel: string | null;
  locationMatch: LocationMatchResult;
  status: CandidateStatus;
  shortlistedAt: string | null;
  clientDecision: string | null;
  clientDecisionAt: string | null;
  clientDecisionNotes: string | null;
  closingDecision: string | null;
  closingNotes: string | null;
  closedAt: string | null;
  aiMatchScore: number | null;
  aiSummary: string | null;
  aiStrengths: string[];
  pdpConsentAt: string | null;
  documents: Array<{
    id: string;
    type: DocumentType;
    expiryDate: string | null;
  }>;
  interviewSlot: {
    startTime: string;
    endTime: string;
    locationOrLink: string | null;
    attendanceStatus: AttendanceStatus;
    checkedInAt: string | null;
  } | null;
};

export type ShortlistAvailableSlot = {
  id: string;
  startTime: string;
  endTime: string;
  locationOrLink: string | null;
};

type ShortlistPortalClientProps = {
  token: string;
  initialCandidates: ShortlistPortalCandidate[];
  initialAvailableSlots: ShortlistAvailableSlot[];
};

export function ShortlistPortalClient({
  token,
  initialCandidates,
  initialAvailableSlots,
}: ShortlistPortalClientProps) {
  const [candidates, setCandidates] = useState(initialCandidates);
  const [availableSlots, setAvailableSlots] = useState(initialAvailableSlots);
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});
  const [slotMap, setSlotMap] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function submitDecision(
    candidateId: string,
    action: "APPROVE" | "REJECT" | "SCHEDULE_INTERVIEW"
  ) {
    setBusyId(candidateId);
    setFeedback(null);
    try {
      const slotId = slotMap[candidateId] || availableSlots[0]?.id;
      if (action === "SCHEDULE_INTERVIEW" && !slotId) {
        setFeedback("Tidak ada slot interview kosong tersedia saat ini.");
        return;
      }

      const res = await fetch(`/api/shortlist/${token}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          candidateId,
          ...(action === "SCHEDULE_INTERVIEW" ? { slotId } : {}),
          notes: notesMap[candidateId]?.trim() || undefined,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        candidate?: {
          status: CandidateStatus;
          clientDecision: string | null;
          clientDecisionAt: string | null;
          clientDecisionNotes: string | null;
          closingDecision: string | null;
          closingNotes: string | null;
          closedAt: string | null;
        };
        slot?: {
          startTime: string;
          endTime: string;
          locationOrLink: string | null;
          attendanceStatus: AttendanceStatus;
          checkedInAt: string | null;
        };
      };

      if (!res.ok || !json.ok || !json.candidate) {
        setFeedback(json.error || "Gagal menyimpan keputusan klien.");
        return;
      }

      setCandidates((prev) =>
        prev.map((c) =>
          c.id === candidateId
            ? {
                ...c,
                status: json.candidate!.status,
                clientDecision: json.candidate!.clientDecision,
                clientDecisionAt: json.candidate!.clientDecisionAt,
                clientDecisionNotes: json.candidate!.clientDecisionNotes,
                closingDecision: json.candidate!.closingDecision,
                closingNotes: json.candidate!.closingNotes,
                closedAt: json.candidate!.closedAt,
                interviewSlot: json.slot ?? c.interviewSlot,
              }
            : c
        )
      );

      if (action === "SCHEDULE_INTERVIEW" && slotId) {
        setAvailableSlots((prev) => prev.filter((s) => s.id !== slotId));
      }

      setFeedback("Keputusan klien berhasil disimpan & dicatat di audit trail.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      {feedback && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900">
          {feedback}
        </div>
      )}

      {candidates.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
          Belum ada kandidat yang lolos verifikasi dokumen untuk proyek ini.
        </div>
      ) : (
        <div className="space-y-4">
          {candidates.map((candidate) => {
            const meta = CANDIDATE_STATUS_META[candidate.status];
            const matchStyle =
              LOCATION_MATCH_BADGE[candidate.locationMatch.status];
            const isBusy = busyId === candidate.id;

            return (
              <article
                key={candidate.id}
                className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-3.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      {candidate.fullName ||
                        candidate.waProfileName ||
                        "Kandidat Terverifikasi"}
                    </h2>
                    <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      {candidate.domicileLabel && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-emerald-600" />
                          {candidate.domicileLabel}
                        </span>
                      )}
                      <span className="font-mono">WA: {candidate.maskedPhone}</span>
                      {candidate.maskedNik && (
                        <span className="font-mono">
                          NIK: {candidate.maskedNik}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {candidate.aiMatchScore !== null && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-bold text-teal-800">
                        <Sparkles className="h-3.5 w-3.5" />
                        Skor AI: {candidate.aiMatchScore}%
                      </span>
                    )}
                    {candidate.locationMatch.status !== "UNSET" && (
                      <span
                        className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${matchStyle.badgeClass}`}
                      >
                        {matchStyle.shortPrefix}
                        {candidate.locationMatch.label}
                      </span>
                    )}
                    {candidate.shortlistedAt && (
                      <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-800">
                        Dikurasi Agensi
                      </span>
                    )}
                    <span
                      className={`rounded-full border px-3 py-1 text-xs font-semibold ${meta.badgeClass}`}
                    >
                      {meta.label}
                    </span>
                  </div>
                </div>

                {candidate.aiSummary && (
                  <div className="rounded-xl border border-teal-200/70 bg-teal-50/40 p-3 text-xs text-slate-700 space-y-1">
                    <p className="font-semibold text-teal-900">
                      Ringkasan Screening AI
                    </p>
                    <p>{candidate.aiSummary}</p>
                  </div>
                )}

                {/* Verified Docs & PDP */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-slate-500">
                    Dokumen Valid:
                  </span>
                  {candidate.documents.map((doc) => (
                    <span
                      key={doc.id}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {doc.type}
                    </span>
                  ))}
                  {candidate.pdpConsentAt && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 ml-auto">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                      UU PDP Consent
                    </span>
                  )}
                </div>

                {/* Interview Slot & Attendance */}
                {candidate.interviewSlot && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal-200/80 bg-teal-50/50 px-3.5 py-2.5 text-xs text-teal-950">
                    <span className="inline-flex items-center gap-2">
                      <CalendarCheck2 className="h-4 w-4 text-teal-700 shrink-0" />
                      <span>
                        <strong>Jadwal Wawancara:</strong>{" "}
                        {formatWibDate(candidate.interviewSlot.startTime)},{" "}
                        {formatWibTime(candidate.interviewSlot.startTime)} –{" "}
                        {formatWibTime(candidate.interviewSlot.endTime)} WIB
                      </span>
                    </span>
                    <span className="rounded-full bg-white border border-teal-200 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800">
                      Kehadiran: {candidate.interviewSlot.attendanceStatus}
                    </span>
                  </div>
                )}

                {/* Closing / Client Decision Banner */}
                {candidate.closedAt && candidate.closingDecision && (
                  <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-950 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold">
                        Keputusan Akhir (Closing): {candidate.closingDecision}
                      </span>
                      <span className="text-emerald-800">
                        {formatWibDateTimeShort(candidate.closedAt)} WIB
                      </span>
                    </div>
                    {candidate.closingNotes && (
                      <p className="text-emerald-900">
                        {candidate.closingNotes}
                      </p>
                    )}
                  </div>
                )}

                {/* Interactive Client Actions */}
                <div className="rounded-xl border border-slate-200/80 bg-[#faf8f5] p-3.5 space-y-2.5">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={notesMap[candidate.id] ?? ""}
                      onChange={(e) =>
                        setNotesMap((prev) => ({
                          ...prev,
                          [candidate.id]: e.target.value,
                        }))
                      }
                      placeholder="Catatan keputusan klien (opsional)..."
                      className="flex-1 min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                    />
                    {availableSlots.length > 0 && !candidate.interviewSlot && (
                      <select
                        value={slotMap[candidate.id] ?? availableSlots[0].id}
                        onChange={(e) =>
                          setSlotMap((prev) => ({
                            ...prev,
                            [candidate.id]: e.target.value,
                          }))
                        }
                        className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                      >
                        {availableSlots.map((slot) => (
                          <option key={slot.id} value={slot.id}>
                            {formatWibDate(slot.startTime)} ·{" "}
                            {formatWibTime(slot.startTime)} WIB
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => submitDecision(candidate.id, "APPROVE")}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      {isBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ThumbsUp className="h-3.5 w-3.5" />
                      )}
                      Approve / Terima (Hire)
                    </button>

                    {!candidate.interviewSlot && availableSlots.length > 0 && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          submitDecision(candidate.id, "SCHEDULE_INTERVIEW")
                        }
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-teal-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-50"
                      >
                        <CalendarCheck2 className="h-3.5 w-3.5" />
                        Jadwalkan Interview
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => submitDecision(candidate.id, "REJECT")}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                    >
                      <ThumbsDown className="h-3.5 w-3.5" />
                      Tolak Kandidat
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
