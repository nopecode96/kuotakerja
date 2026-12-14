"use client";

import { useState } from "react";
import Link from "next/link";
import type {
  AttendanceStatus,
  CandidateStatus,
  DocumentType,
  DocumentVerificationStatus,
} from "@prisma/client";
import {
  Briefcase,
  CalendarCheck2,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  History,
  MapPin,
  Phone,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserCheck,
  XCircle,
} from "lucide-react";
import {
  CANDIDATE_STATUS_META,
  formatWibDate,
  formatWibDateTimeShort,
  formatWibTime,
} from "@/lib/format";
import {
  LocationAutocomplete,
  type LocationOptionValue,
} from "@/components/ui/location-autocomplete";
import {
  LOCATION_MATCH_BADGE,
  matchesCandidateLocationFilter,
} from "@/lib/location-badges";
import type { LocationMatchResult } from "@/lib/regions";

export type PipelineCandidateItem = {
  id: string;
  fullName: string | null;
  waProfileName: string | null;
  waPhone: string;
  nik: string | null;
  domicile: string | null;
  domicileProvinceId: string | null;
  domicileRegencyId: string | null;
  preferredLocations: Array<{
    provinceId: string;
    regencyId: string | null;
    label: string;
  }>;
  locationMatch: LocationMatchResult;
  status: CandidateStatus;
  inTalentPool: boolean;
  shortlistedAt: string | null;
  closingDecision: string | null;
  closingNotes: string | null;
  closedAt: string | null;
  closedBy: string | null;
  rejectionReason: string | null;
  magicLinkToken: string;
  magicLinkUrl: string;
  shortlistUrl: string;
  aiMatchScore: number | null;
  aiSummary: string | null;
  pdpConsentAt: string | null;
  createdAt: string;
  project: {
    id: string;
    code: string;
    title: string;
    category: string | null;
    shortlistToken: string;
    requiredDocuments: DocumentType[];
  };
  documents: Array<{
    id: string;
    type: DocumentType;
    verificationStatus: DocumentVerificationStatus;
    expiryDate: string | null;
    aiFailureReason: string | null;
  }>;
  interviewSlot: {
    startTime: string;
    endTime: string;
    locationOrLink: string | null;
    attendanceStatus: AttendanceStatus;
    qrCheckinToken: string | null;
    checkedInAt: string | null;
  } | null;
  auditLogs: Array<{
    id: string;
    actor: string;
    action: string;
    fromStatus: CandidateStatus | null;
    toStatus: CandidateStatus | null;
    notes: string | null;
    createdAt: string;
  }>;
};

export type OpenReplacementClaimItem = {
  id: string;
  projectCode: string;
  projectTitle: string;
  originalCandidateName: string;
  reason: string;
  guaranteeExpiresAt: string;
};

type CandidatesPipelineClientProps = {
  initialCandidates: PipelineCandidateItem[];
  projects: Array<{ id: string; code: string; title: string }>;
  initialOpenClaims?: OpenReplacementClaimItem[];
};

const ALL_STATUSES: Array<{ value: "ALL" | CandidateStatus; label: string }> = [
  { value: "ALL", label: "Semua Status" },
  { value: "PENDING_SCREENING", label: "Menunggu Screening" },
  { value: "KNOCKOUT_FAILED", label: "Tidak Lolos Syarat" },
  { value: "PENDING_DOCUMENTS", label: "Unggah Dokumen" },
  { value: "DOCUMENTS_FAILED", label: "Dokumen Perlu Ulang" },
  { value: "VERIFIED", label: "Dokumen Valid (AI)" },
  { value: "INTERVIEW_SCHEDULED", label: "Jadwal Terkunci" },
  { value: "SHORTLISTED", label: "Shortlist Klien" },
  { value: "WAITLIST", label: "Daftar Tunggu" },
  { value: "WARM_POOL", label: "Warm Talent Pool" },
  { value: "HIRED", label: "Diterima Kerja" },
  { value: "REJECTED", label: "Ditolak" },
];

export function CandidatesPipelineClient({
  initialCandidates,
  projects,
  initialOpenClaims = [],
}: CandidatesPipelineClientProps) {
  const [candidates, setCandidates] =
    useState<PipelineCandidateItem[]>(initialCandidates);
  const [openClaims, setOpenClaims] =
    useState<OpenReplacementClaimItem[]>(initialOpenClaims);
  const [claimBanner, setClaimBanner] = useState<string | null>(null);
  const [projectFilter, setProjectFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | CandidateStatus>(
    "ALL"
  );
  const [search, setSearch] = useState("");
  const [locationFilter, setLocationFilter] =
    useState<LocationOptionValue | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [closingNotesMap, setClosingNotesMap] = useState<Record<string, string>>(
    {}
  );

  const filtered = candidates.filter((c) => {
    const matchesProject =
      projectFilter === "ALL" || c.project.id === projectFilter;
    const matchesStatus = statusFilter === "ALL" || c.status === statusFilter;
    const matchesLoc = matchesCandidateLocationFilter(c, locationFilter);
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      (c.fullName?.toLowerCase().includes(q) ?? false) ||
      (c.waProfileName?.toLowerCase().includes(q) ?? false) ||
      c.waPhone.toLowerCase().includes(q) ||
      (c.nik?.includes(q) ?? false) ||
      (c.domicile?.toLowerCase().includes(q) ?? false);
    return matchesProject && matchesStatus && matchesLoc && matchesSearch;
  });

  async function patchCandidate(
    candidateId: string,
    payload: Record<string, unknown>
  ) {
    setUpdatingId(candidateId);
    try {
      const res = await fetch(`/api/candidates/${candidateId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        candidate: {
          status: CandidateStatus;
          inTalentPool: boolean;
          shortlistedAt: string | null;
          closingDecision: string | null;
          closingNotes: string | null;
          closedAt: string | null;
          closedBy: string | null;
        };
        auditLog?: PipelineCandidateItem["auditLogs"][number];
      };
      setCandidates((prev) =>
        prev.map((item) =>
          item.id === candidateId
            ? {
                ...item,
                status: data.candidate.status,
                inTalentPool: data.candidate.inTalentPool,
                shortlistedAt: data.candidate.shortlistedAt,
                closingDecision: data.candidate.closingDecision,
                closingNotes: data.candidate.closingNotes,
                closedAt: data.candidate.closedAt,
                closedBy: data.candidate.closedBy,
                auditLogs: data.auditLog
                  ? [data.auditLog, ...item.auditLogs]
                  : item.auditLogs,
              }
            : item
        )
      );
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleRunAiReview(candidateId: string) {
    setUpdatingId(candidateId);
    setClaimBanner(null);
    try {
      const res = await fetch(`/api/candidates/${candidateId}/ai-review`, {
        method: "POST",
      });
      const data = (await res.json()) as {
        ok?: boolean;
        evaluation?: { aiMatchScore: number | null; aiSummary: string | null };
      };
      if (!res.ok || !data.evaluation) return;
      setCandidates((prev) =>
        prev.map((c) =>
          c.id === candidateId
            ? {
                ...c,
                aiMatchScore: data.evaluation!.aiMatchScore,
                aiSummary: data.evaluation!.aiSummary,
              }
            : c
        )
      );
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleOpenReplacementClaim(candidate: PipelineCandidateItem) {
    setUpdatingId(candidate.id);
    setClaimBanner(null);
    try {
      const reason =
        closingNotesMap[candidate.id]?.trim() ||
        "Kandidat tidak melanjutkan / mengundurkan diri dalam masa garansi";
      const res = await fetch("/api/replacement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: candidate.project.id,
          originalCandidateId: candidate.id,
          reason,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        claim?: { id: string; guaranteeExpiresAt: string; reason: string };
        alreadyOpen?: boolean;
        error?: string;
      };
      if (!res.ok || !json.claim) {
        setClaimBanner(json.error || "Gagal membuka klaim Replacement Guarantee.");
        return;
      }
      if (!json.alreadyOpen) {
        setOpenClaims((prev) => [
          {
            id: json.claim!.id,
            projectCode: candidate.project.code,
            projectTitle: candidate.project.title,
            originalCandidateName:
              candidate.fullName || candidate.waProfileName || candidate.waPhone,
            reason: json.claim!.reason,
            guaranteeExpiresAt: json.claim!.guaranteeExpiresAt,
          },
          ...prev,
        ]);
      }
      setClaimBanner(
        `Klaim Replacement Guarantee dibuka untuk ${candidate.project.code}. Pilih pengganti di Warm Talent Pool tanpa memotong kredit baru.`
      );
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Filters */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs space-y-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, no. WA, NIK, domisili..."
            className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
          />

          <select
            aria-label="Filter proyek"
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
          >
            <option value="ALL">Semua Proyek</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} — {p.title}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter status kandidat"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as "ALL" | CandidateStatus)
            }
            className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
          >
            {ALL_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>

        <LocationAutocomplete
          id="pipeline-location-filter"
          placeholder="Filter lokasi domisili atau preferensi penempatan kandidat..."
          value={locationFilter}
          onChange={setLocationFilter}
        />
      </div>

      {/* Replacement Guarantee Open Claims Banner */}
      {openClaims.length > 0 && (
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-indigo-950">
            <RefreshCw className="h-4 w-4 text-indigo-700" />
            <span>
              Replacement Guarantee Aktif ({openClaims.length} klaim bebas kuota)
            </span>
          </div>
          <div className="space-y-1.5">
            {openClaims.map((cl) => (
              <div
                key={cl.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/90 border border-indigo-200/80 px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-mono font-bold text-slate-900">
                    {cl.projectCode}
                  </span>{" "}
                  · Pengganti untuk <strong>{cl.originalCandidateName}</strong>{" "}
                  <span className="text-slate-500">({cl.reason})</span>
                </div>
                <Link
                  href={`/talent-pool?replacementClaimId=${cl.id}`}
                  className="inline-flex min-h-[34px] items-center rounded-lg bg-indigo-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700"
                >
                  Pilih Pengganti di Talent Pool →
                </Link>
              </div>
            ))}
          </div>
        </div>
      )}

      {claimBanner && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900">
          {claimBanner}
        </div>
      )}

      {/* Results Count */}
      <p className="text-xs font-medium text-slate-500">
        Menampilkan <strong>{filtered.length}</strong> dari{" "}
        <strong>{candidates.length}</strong> kandidat
      </p>

      {/* Candidate List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
          Tidak ada kandidat yang cocok dengan filter saat ini.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((candidate) => {
            const meta = CANDIDATE_STATUS_META[candidate.status];
            const matchStyle =
              LOCATION_MATCH_BADGE[candidate.locationMatch.status];
            const isUpdating = updatingId === candidate.id;
            const docMap = new Map(candidate.documents.map((d) => [d.type, d]));
            const notesVal =
              closingNotesMap[candidate.id] ?? candidate.closingNotes ?? "";

            return (
              <article
                key={candidate.id}
                className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-4"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-bold text-slate-900">
                        {candidate.fullName ||
                          candidate.waProfileName ||
                          candidate.waPhone}
                      </h2>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      {candidate.shortlistedAt && (
                        <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-800">
                          Di Shortlist Klien
                        </span>
                      )}
                      <span className="rounded-md bg-[#faf8f5] border border-slate-200 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
                        {candidate.project.code}
                      </span>
                      {candidate.locationMatch.status !== "UNSET" && (
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${matchStyle.badgeClass}`}
                        >
                          {matchStyle.shortPrefix}
                          {candidate.locationMatch.label}
                        </span>
                      )}
                      {candidate.aiMatchScore !== null && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-[11px] font-bold text-teal-800">
                          <Sparkles className="h-3 w-3" />
                          AI: {candidate.aiMatchScore}%
                        </span>
                      )}
                      {candidate.pdpConsentAt && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          PDP
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3.5 w-3.5 text-slate-400" />
                        {candidate.waPhone}
                      </span>
                      {candidate.domicile && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-slate-400" />
                          {candidate.domicile}
                        </span>
                      )}
                      {candidate.nik && (
                        <span className="font-mono text-slate-700">
                          NIK: {candidate.nik}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 text-slate-500">
                        <Briefcase className="h-3.5 w-3.5 text-slate-400" />
                        {candidate.project.title}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Link
                      href={candidate.shortlistUrl}
                      target="_blank"
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
                    >
                      Shortlist Klien
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                    <Link
                      href={candidate.magicLinkUrl}
                      target="_blank"
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Form Pelamar
                      <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                    </Link>
                  </div>
                </div>

                {/* Documents AI Vision Summary */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-slate-500">
                    Dokumen AI:
                  </span>
                  {candidate.project.requiredDocuments.map((reqType) => {
                    const doc = docMap.get(reqType);
                    const verified = doc?.verificationStatus === "VERIFIED";
                    const rejected = doc?.verificationStatus === "REJECTED";
                    return (
                      <span
                        key={reqType}
                        title={doc?.aiFailureReason ?? undefined}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                          verified
                            ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                            : rejected
                              ? "border-rose-200 bg-rose-50 text-rose-700"
                              : "border-slate-200 bg-slate-50 text-slate-600"
                        }`}
                      >
                        {verified && <CheckCircle2 className="h-3.5 w-3.5" />}
                        {rejected && <XCircle className="h-3.5 w-3.5" />}
                        {reqType}
                        {doc?.expiryDate && (
                          <span className="font-normal opacity-80">
                            (s/d{" "}
                            {new Date(doc.expiryDate).toLocaleDateString(
                              "id-ID"
                            )}
                            )
                          </span>
                        )}
                      </span>
                    );
                  })}
                </div>

                {/* Scheduled Interview & QR Check-in */}
                {candidate.interviewSlot && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-950">
                    <span className="inline-flex items-center gap-2">
                      <CalendarCheck2 className="h-4 w-4 text-emerald-700 shrink-0" />
                      <span>
                        <strong>Jadwal Interview:</strong>{" "}
                        {formatWibDate(candidate.interviewSlot.startTime)},{" "}
                        {formatWibTime(candidate.interviewSlot.startTime)} –{" "}
                        {formatWibTime(candidate.interviewSlot.endTime)} WIB
                        {candidate.interviewSlot.locationOrLink
                          ? ` · ${candidate.interviewSlot.locationOrLink}`
                          : ""}
                      </span>
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full border border-emerald-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                        {candidate.interviewSlot.attendanceStatus}
                      </span>
                      {candidate.interviewSlot.qrCheckinToken && (
                        <Link
                          href={`/checkin/${candidate.interviewSlot.qrCheckinToken}`}
                          target="_blank"
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                        >
                          <QrCode className="h-3 w-3" />
                          QR Check-In
                        </Link>
                      )}
                    </div>
                  </div>
                )}

                {candidate.aiSummary && (
                  <div className="rounded-xl border border-teal-200/80 bg-teal-50/40 px-3.5 py-2.5 text-xs text-slate-700">
                    <span className="font-semibold text-teal-900">
                      Ringkasan Gemini AI:
                    </span>{" "}
                    {candidate.aiSummary}
                  </div>
                )}

                {candidate.closedAt && candidate.closingDecision && (
                  <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-950 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold">
                        Keputusan Closing: {candidate.closingDecision}
                      </span>
                      <span className="text-emerald-800">
                        {formatWibDateTimeShort(candidate.closedAt)} WIB
                        {candidate.closedBy ? ` · oleh ${candidate.closedBy}` : ""}
                      </span>
                    </div>
                    {candidate.closingNotes && (
                      <p className="text-emerald-900">{candidate.closingNotes}</p>
                    )}
                  </div>
                )}

                {candidate.status === "KNOCKOUT_FAILED" &&
                  candidate.rejectionReason && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-800">
                      <strong>Alasan Gugur:</strong> {candidate.rejectionReason}
                    </div>
                  )}

                {/* Shortlist Curation & Closing Workflow */}
                <div className="rounded-xl bg-[#faf8f5] border border-slate-200/80 p-3.5 space-y-3">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={notesVal}
                      onChange={(e) =>
                        setClosingNotesMap((prev) => ({
                          ...prev,
                          [candidate.id]: e.target.value,
                        }))
                      }
                      placeholder="Catatan shortlist / keputusan closing (mis. Lolos user interview, siap penempatan)..."
                      className="flex-1 min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {!candidate.shortlistedAt &&
                      candidate.status !== "KNOCKOUT_FAILED" && (
                        <button
                          type="button"
                          disabled={isUpdating}
                          onClick={() =>
                            patchCandidate(candidate.id, {
                              status: "SHORTLISTED",
                              shortlisted: true,
                              closingNotes: notesVal || null,
                            })
                          }
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50"
                        >
                          <ClipboardCheck className="h-3.5 w-3.5" />
                          Tambahkan ke Shortlist Klien
                        </button>
                      )}

                    {candidate.status !== "HIRED" && (
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() =>
                          patchCandidate(candidate.id, {
                            closingDecision: "HIRED",
                            closingNotes: notesVal || "Diterima kerja oleh klien",
                          })
                        }
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        Catat Closing (HIRED)
                      </button>
                    )}

                    {candidate.status !== "WARM_POOL" && (
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() =>
                          patchCandidate(candidate.id, {
                            status: "WARM_POOL",
                            inTalentPool: true,
                            talentPoolNotes: notesVal || null,
                          })
                        }
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-100 disabled:opacity-50"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        Simpan ke Warm Pool
                      </button>
                    )}

                    {candidate.status !== "REJECTED" && (
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() =>
                          patchCandidate(candidate.id, {
                            closingDecision: "REJECTED",
                            closingNotes: notesVal || "Tidak dilanjutkan",
                          })
                        }
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Tolak
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={() => handleRunAiReview(candidate.id)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-teal-200 bg-white px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-50"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {candidate.aiMatchScore !== null
                        ? "Perbarui Skor AI"
                        : "Evaluasi AI"}
                    </button>

                    {(candidate.status === "HIRED" ||
                      candidate.status === "SHORTLISTED") && (
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() => handleOpenReplacementClaim(candidate)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-50 disabled:opacity-50"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Klaim Pengganti (Garansi)
                      </button>
                    )}
                  </div>
                </div>

                {/* Audit Trail */}
                {candidate.auditLogs.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                      <History className="h-3.5 w-3.5" />
                      <span>Riwayat Audit Keputusan</span>
                    </div>
                    <ul className="space-y-1 text-[11px] text-slate-600">
                      {candidate.auditLogs.slice(0, 3).map((log) => (
                        <li key={log.id} className="flex flex-wrap gap-1.5">
                          <span className="font-mono font-semibold text-slate-700">
                            [{log.action}]
                          </span>
                          <span>
                            {log.fromStatus ?? "-"} → {log.toStatus ?? "-"}
                          </span>
                          {log.notes && <span>· {log.notes}</span>}
                          <span className="text-slate-400">
                            ({formatWibDateTimeShort(log.createdAt)} WIB)
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
