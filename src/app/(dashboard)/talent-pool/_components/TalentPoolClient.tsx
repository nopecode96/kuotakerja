"use client";

import { useMemo, useState } from "react";
import type { CandidateStatus, WhatsAppQueueStatus } from "@prisma/client";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  MapPin,
  Phone,
  RefreshCw,
  Send,
  Sparkles,
} from "lucide-react";
import {
  LocationAutocomplete,
  type LocationOptionValue,
} from "@/components/ui/location-autocomplete";
import { CANDIDATE_STATUS_META } from "@/lib/format";
import {
  LOCATION_MATCH_BADGE,
  matchesCandidateLocationFilter,
} from "@/lib/location-badges";
import { computeCandidateLocationMatch, JOB_CATEGORIES } from "@/lib/regions";

export type PoolCandidateItem = {
  id: string;
  fullName: string | null;
  waProfileName: string | null;
  waPhone: string;
  domicile: string | null;
  domicileProvinceId: string | null;
  domicileRegencyId: string | null;
  preferredLocations: Array<{
    provinceId: string;
    regencyId: string | null;
    districtId: string | null;
    label: string;
  }>;
  status: CandidateStatus;
  inTalentPool: boolean;
  talentPoolNotes: string | null;
  projectCode: string;
  projectTitle: string;
  projectCategory: string | null;
};

export type PoolActiveProject = {
  id: string;
  code: string;
  title: string;
  category: string | null;
  locationLabel: string | null;
  provinceId: string | null;
  regencyId: string | null;
  placementLocations: Array<{
    provinceId: string;
    regencyId: string | null;
    label: string;
  }>;
};

export type PoolReplacementClaim = {
  id: string;
  projectId: string;
  projectCode: string;
  projectTitle: string;
  originalCandidateName: string;
  reason: string;
};

type TalentPoolClientProps = {
  initialCandidates: PoolCandidateItem[];
  activeProjects: PoolActiveProject[];
  initialOpenClaims: PoolReplacementClaim[];
  initialSelectedClaimId?: string;
  initialQueueCounts: Record<WhatsAppQueueStatus, number>;
};

const POOL_STATUS_FILTERS: Array<{
  value: "ALL" | CandidateStatus;
  label: string;
}> = [
  { value: "ALL", label: "Semua Status" },
  { value: "WARM_POOL", label: "Warm Talent Pool" },
  { value: "VERIFIED", label: "Dokumen Valid (AI)" },
  { value: "INTERVIEW_SCHEDULED", label: "Jadwal Terkunci" },
  { value: "SHORTLISTED", label: "Shortlist Klien" },
  { value: "WAITLIST", label: "Daftar Tunggu" },
];

export function TalentPoolClient({
  initialCandidates,
  activeProjects,
  initialOpenClaims,
  initialSelectedClaimId = "",
  initialQueueCounts,
}: TalentPoolClientProps) {
  const [candidates, setCandidates] =
    useState<PoolCandidateItem[]>(initialCandidates);
  const [openClaims, setOpenClaims] =
    useState<PoolReplacementClaim[]>(initialOpenClaims);
  const [selectedClaimId, setSelectedClaimId] = useState(
    initialSelectedClaimId
  );
  const [queueCounts, setQueueCounts] = useState(initialQueueCounts);

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | CandidateStatus>(
    "ALL"
  );
  const [locationFilter, setLocationFilter] =
    useState<LocationOptionValue | null>(null);
  const [onlyMarkedPool, setOnlyMarkedPool] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [targetProjectId, setTargetProjectId] = useState(
    activeProjects[0]?.id ?? ""
  );
  const [customMessage, setCustomMessage] = useState("");
  const [useAiDraft, setUseAiDraft] = useState(false);
  const [sending, setSending] = useState(false);
  const [drainingQueue, setDrainingQueue] = useState(false);
  const [fulfillingClaim, setFulfillingClaim] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const selectedTargetProject = useMemo(
    () => activeProjects.find((p) => p.id === targetProjectId) ?? null,
    [activeProjects, targetProjectId]
  );

  const filtered = candidates.filter((c) => {
    if (onlyMarkedPool && !c.inTalentPool && c.status !== "WARM_POOL") {
      return false;
    }
    if (statusFilter !== "ALL" && c.status !== statusFilter) {
      return false;
    }
    if (categoryFilter && c.projectCategory !== categoryFilter) {
      return false;
    }
    if (!matchesCandidateLocationFilter(c, locationFilter)) {
      return false;
    }

    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      (c.fullName?.toLowerCase().includes(q) ?? false) ||
      (c.waProfileName?.toLowerCase().includes(q) ?? false) ||
      (c.domicile?.toLowerCase().includes(q) ?? false) ||
      c.preferredLocations.some((pl) => pl.label.toLowerCase().includes(q)) ||
      (c.talentPoolNotes?.toLowerCase().includes(q) ?? false) ||
      c.waPhone.includes(q)
    );
  });

  function toggleSelect(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function toggleSelectAll() {
    if (selectedIds.length === filtered.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filtered.map((c) => c.id));
    }
  }

  async function refreshQueueCounts() {
    const res = await fetch("/api/whatsapp/queue");
    if (!res.ok) return;
    const data = (await res.json()) as {
      counts?: Record<WhatsAppQueueStatus, number>;
    };
    if (data.counts) setQueueCounts(data.counts);
  }

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (selectedIds.length === 0) {
      setError("Pilih minimal 1 kandidat terlebih dahulu.");
      return;
    }
    if (!targetProjectId) {
      setError("Pilih proyek tujuan yang masih aktif.");
      return;
    }

    setSending(true);
    try {
      const res = await fetch("/api/talent-pool/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          candidateIds: selectedIds,
          targetProjectId,
          customMessage: customMessage.trim() || undefined,
          dispatchMode: "QUEUE",
          useAiDraft,
        }),
      });

      const data = (await res.json()) as {
        invitedCount?: number;
        queuedCount?: number;
        processedNow?: number;
        targetProjectCode?: string;
        error?: string;
      };

      if (!res.ok) {
        setError(data.error || "Gagal memasukkan broadcast ke antrean WA.");
        return;
      }

      setSuccessMsg(
        `Broadcast untuk ${data.targetProjectCode} dijadwalkan untuk ${data.invitedCount} kandidat (${data.processedNow ?? 0} langsung terkirim, ${data.queuedCount ?? 0} dalam antrean bertahap).`
      );
      const stamp = new Date().toLocaleString("id-ID", {
        timeZone: "Asia/Jakarta",
      });
      setCandidates((prev) =>
        prev.map((c) =>
          selectedIds.includes(c.id)
            ? {
                ...c,
                talentPoolNotes: c.talentPoolNotes
                  ? `${c.talentPoolNotes}\n[Diundang ke ${data.targetProjectCode} (${stamp})]`
                  : `[Diundang ke ${data.targetProjectCode} (${stamp})]`,
              }
            : c
        )
      );
      setSelectedIds([]);
      setCustomMessage("");
      await refreshQueueCounts();
    } catch {
      setError("Gagal terhubung ke server.");
    } finally {
      setSending(false);
    }
  }

  async function handleDrainQueue() {
    setError(null);
    setSuccessMsg(null);
    setDrainingQueue(true);
    try {
      const res = await fetch("/api/whatsapp/queue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ limit: 25 }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        result?: { processed: number; delivered: number; sent: number; failed: number };
        counts?: Record<WhatsAppQueueStatus, number>;
      };
      if (json.counts) setQueueCounts(json.counts);
      if (json.result) {
        setSuccessMsg(
          `Antrean WhatsApp diproses: ${json.result.processed} pesan (${json.result.delivered + json.result.sent} sukses, ${json.result.failed} gagal).`
        );
      }
    } finally {
      setDrainingQueue(false);
    }
  }

  async function handleFulfillReplacement() {
    if (!selectedClaimId || selectedIds.length !== 1) {
      setError(
        "Pilih tepat 1 kandidat dan klaim Replacement Guarantee yang ingin dipenuhi."
      );
      return;
    }
    setError(null);
    setSuccessMsg(null);
    setFulfillingClaim(true);
    try {
      const res = await fetch("/api/replacement", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          claimId: selectedClaimId,
          replacementCandidateId: selectedIds[0],
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setError(json.error || "Gagal menetapkan kandidat pengganti garansi.");
        return;
      }

      const fulfilled = openClaims.find((c) => c.id === selectedClaimId);
      setOpenClaims((prev) => prev.filter((c) => c.id !== selectedClaimId));
      setSelectedClaimId("");
      setSelectedIds([]);
      setSuccessMsg(
        `Kandidat berhasil ditetapkan sebagai pengganti Replacement Guarantee untuk ${fulfilled?.projectCode ?? "proyek"} tanpa potongan kuota baru!`
      );
      await refreshQueueCounts();
    } finally {
      setFulfillingClaim(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left: Search & Selectable Candidates */}
      <div className="lg:col-span-7 space-y-4">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs space-y-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, domisili, atau catatan..."
              className="flex-1 min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            />
            <button
              type="button"
              onClick={toggleSelectAll}
              className="min-h-[44px] rounded-xl border border-slate-200 bg-[#faf8f5] px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              {selectedIds.length === filtered.length && filtered.length > 0
                ? "Batal Pilih Semua"
                : "Pilih Semua"}
            </button>
          </div>

          <LocationAutocomplete
            id="talent-pool-location-filter"
            label="Filter Domisili / Kesediaan Penempatan"
            placeholder="Ketik kota atau provinsi (misal Bandung, Bekasi, Jawa Barat)..."
            value={locationFilter}
            onChange={setLocationFilter}
          />

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="pool-category-filter"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Kategori Pekerjaan
              </label>
              <select
                id="pool-category-filter"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
              >
                <option value="">Semua Kategori</option>
                {JOB_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="pool-status-filter"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Status Kandidat
              </label>
              <select
                id="pool-status-filter"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as "ALL" | CandidateStatus)
                }
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
              >
                {POOL_STATUS_FILTERS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={onlyMarkedPool}
              onChange={(e) => setOnlyMarkedPool(e.target.checked)}
              className="h-4 w-4 accent-emerald-600"
            />
            Hanya tampilkan yang sudah ditandai masuk Warm Pool
          </label>
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
            Tidak ada kandidat yang sesuai filter lokasi, kategori, atau status.
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((candidate) => {
              const checked = selectedIds.includes(candidate.id);
              const meta = CANDIDATE_STATUS_META[candidate.status];
              const match = computeCandidateLocationMatch(
                candidate,
                selectedTargetProject
              );
              const matchStyle = LOCATION_MATCH_BADGE[match.status];

              return (
                <label
                  key={candidate.id}
                  className={`flex cursor-pointer items-start gap-3.5 rounded-2xl border p-4 shadow-2xs transition-colors ${
                    checked
                      ? "border-emerald-600 bg-emerald-50/40"
                      : "border-slate-200/90 bg-white hover:border-slate-300"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleSelect(candidate.id)}
                    className="mt-1 h-4.5 w-4.5 accent-emerald-600 shrink-0"
                  />

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-bold text-slate-900">
                        {candidate.fullName ||
                          candidate.waProfileName ||
                          candidate.waPhone}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {selectedTargetProject && (
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${matchStyle.badgeClass}`}
                          >
                            {matchStyle.shortPrefix}
                            {match.label}
                          </span>
                        )}
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3.5 w-3.5 text-slate-400" />
                        {candidate.waPhone}
                      </span>
                      {candidate.domicile && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-emerald-600" />
                          {candidate.domicile}
                        </span>
                      )}
                      <span className="font-mono text-slate-500">
                        Asal: {candidate.projectCode}
                      </span>
                      {candidate.projectCategory && (
                        <span className="text-slate-500">
                          · {candidate.projectCategory}
                        </span>
                      )}
                    </div>

                    {candidate.preferredLocations.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1 pt-0.5">
                        <span className="text-[11px] text-slate-500">
                          Bersedia di:
                        </span>
                        {candidate.preferredLocations.map((pref) => (
                          <span
                            key={`${pref.provinceId}:${pref.regencyId ?? ""}`}
                            className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-700"
                          >
                            {pref.label}
                          </span>
                        ))}
                      </div>
                    )}

                    {candidate.talentPoolNotes && (
                      <p className="whitespace-pre-line rounded-lg bg-[#faf8f5] border border-slate-200/70 px-2.5 py-1.5 text-[11px] text-slate-600">
                        {candidate.talentPoolNotes}
                      </p>
                    )}
                  </div>
                </label>
              );
            })}
          </div>
        )}
      </div>

      {/* Right: Queue Broadcast Composer + Replacement Guarantee */}
      <div className="lg:col-span-5 space-y-4 h-fit lg:sticky lg:top-6">
        <form
          onSubmit={handleInvite}
          className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-4"
        >
          <div className="flex items-center gap-2">
            <Sparkles className="h-4.5 w-4.5 text-teal-700" />
            <h2 className="text-base font-bold text-slate-900">
              Broadcast Antrean WhatsApp
            </h2>
          </div>

          <div className="rounded-xl bg-[#faf8f5] border border-slate-200/80 p-3 text-xs text-slate-700 space-y-1">
            <p>
              Kandidat terpilih: <strong>{selectedIds.length}</strong> orang
            </p>
            <p className="text-slate-500">
              Status antrean WA: <strong>{queueCounts.QUEUED}</strong> antre ·{" "}
              <strong>{queueCounts.DELIVERED + queueCounts.SENT}</strong> terkirim ·{" "}
              <strong>{queueCounts.FAILED}</strong> gagal
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Proyek Tujuan Aktif
            </label>
            <select
              value={targetProjectId}
              onChange={(e) => setTargetProjectId(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900"
            >
              {activeProjects.length === 0 ? (
                <option value="">Belum ada proyek aktif</option>
              ) : (
                activeProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.title}
                    {p.locationLabel ? ` (${p.locationLabel})` : ""}
                  </option>
                ))
              )}
            </select>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={useAiDraft}
              onChange={(e) => setUseAiDraft(e.target.checked)}
              className="h-4 w-4 accent-emerald-600"
            />
            Susun sapaan personal otomatis dengan Gemini AI (hemat kuota)
          </label>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Pesan Tambahan (Opsional)
            </label>
            <textarea
              rows={3}
              value={customMessage}
              onChange={(e) => setCustomMessage(e.target.value)}
              placeholder="Kosongkan untuk template otomatis atau AI draft..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-700" />
              <span>{successMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={sending || selectedIds.length === 0 || !targetProjectId}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {sending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Menjadwalkan Antrean...
              </>
            ) : (
              <>
                <Send className="h-4 w-4" />
                Jadwalkan Broadcast WhatsApp
              </>
            )}
          </button>

          {queueCounts.QUEUED > 0 && (
            <button
              type="button"
              disabled={drainingQueue}
              onClick={handleDrainQueue}
              className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-4 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-50"
            >
              {drainingQueue ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Proses Antrean WA Sekarang ({queueCounts.QUEUED})
            </button>
          )}
        </form>

        {/* Replacement Guarantee Fulfillment Box */}
        {openClaims.length > 0 && (
          <div className="rounded-2xl border border-indigo-200 bg-white p-5 shadow-2xs space-y-3">
            <div className="flex items-center gap-2">
              <RefreshCw className="h-4.5 w-4.5 text-indigo-700" />
              <h2 className="text-sm font-bold text-slate-900">
                Penuhi Klaim Replacement Guarantee
              </h2>
            </div>
            <p className="text-xs text-slate-600">
              Pilih <strong>1 kandidat</strong> dari daftar kiri untuk menggantikan kandidat garansi secara gratis (tanpa memotong kuota baru).
            </p>
            <select
              value={selectedClaimId}
              onChange={(e) => setSelectedClaimId(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
            >
              <option value="">-- Pilih Klaim Garansi Aktif --</option>
              {openClaims.map((cl) => (
                <option key={cl.id} value={cl.id}>
                  {cl.projectCode} — Pengganti {cl.originalCandidateName} ({cl.reason})
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={
                fulfillingClaim || !selectedClaimId || selectedIds.length !== 1
              }
              onClick={handleFulfillReplacement}
              className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {fulfillingClaim
                ? "Menetapkan Pengganti..."
                : "Tetapkan Pengganti Bebas Kuota"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
