"use client";

import { useState } from "react";
import Link from "next/link";
import type {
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

export type PipelineCandidateItem = {
  id: string;
  fullName: string | null;
  waProfileName: string | null;
  waPhone: string;
  nik: string | null;
  domicile: string | null;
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
  createdAt: string;
  project: {
    id: string;
    code: string;
    title: string;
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

type CandidatesPipelineClientProps = {
  initialCandidates: PipelineCandidateItem[];
  projects: Array<{ id: string; code: string; title: string }>;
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
}: CandidatesPipelineClientProps) {
  const [candidates, setCandidates] =
    useState<PipelineCandidateItem[]>(initialCandidates);
  const [projectFilter, setProjectFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | CandidateStatus>(
    "ALL"
  );
  const [search, setSearch] = useState("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [closingNotesMap, setClosingNotesMap] = useState<Record<string, string>>(
    {}
  );

  const filtered = candidates.filter((c) => {
    const matchesProject =
      projectFilter === "ALL" || c.project.id === projectFilter;
    const matchesStatus = statusFilter === "ALL" || c.status === statusFilter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      (c.fullName?.toLowerCase().includes(q) ?? false) ||
      (c.waProfileName?.toLowerCase().includes(q) ?? false) ||
      c.waPhone.toLowerCase().includes(q) ||
      (c.nik?.includes(q) ?? false) ||
      (c.domicile?.toLowerCase().includes(q) ?? false);
    return matchesProject && matchesStatus && matchesSearch;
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

  return (
    <div className="space-y-6">
      {/* Filters */}
      <div className="grid gap-3 sm:grid-cols-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs">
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

                {/* Scheduled Interview or Knockout Rejection */}
                {candidate.interviewSlot && (
                  <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-950">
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
