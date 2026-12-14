"use client";

import { useState } from "react";
import type { CandidateStatus } from "@prisma/client";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  MapPin,
  Phone,
  Send,
  Sparkles,
} from "lucide-react";
import { CANDIDATE_STATUS_META } from "@/lib/format";

export type PoolCandidateItem = {
  id: string;
  fullName: string | null;
  waProfileName: string | null;
  waPhone: string;
  domicile: string | null;
  status: CandidateStatus;
  inTalentPool: boolean;
  talentPoolNotes: string | null;
  projectCode: string;
  projectTitle: string;
};

type TalentPoolClientProps = {
  initialCandidates: PoolCandidateItem[];
  activeProjects: Array<{ id: string; code: string; title: string }>;
};

export function TalentPoolClient({
  initialCandidates,
  activeProjects,
}: TalentPoolClientProps) {
  const [candidates, setCandidates] =
    useState<PoolCandidateItem[]>(initialCandidates);
  const [search, setSearch] = useState("");
  const [onlyMarkedPool, setOnlyMarkedPool] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [targetProjectId, setTargetProjectId] = useState(
    activeProjects[0]?.id ?? ""
  );
  const [customMessage, setCustomMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const filtered = candidates.filter((c) => {
    if (onlyMarkedPool && !c.inTalentPool && c.status !== "WARM_POOL") {
      return false;
    }
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      (c.fullName?.toLowerCase().includes(q) ?? false) ||
      (c.waProfileName?.toLowerCase().includes(q) ?? false) ||
      (c.domicile?.toLowerCase().includes(q) ?? false) ||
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
        }),
      });

      const data = (await res.json()) as {
        invitedCount?: number;
        targetProjectCode?: string;
        error?: string;
      };

      if (!res.ok) {
        setError(data.error || "Gagal mengirim undangan WhatsApp.");
        return;
      }

      setSuccessMsg(
        `Berhasil mengirim undangan WhatsApp untuk proyek ${data.targetProjectCode} kepada ${data.invitedCount} kandidat.`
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
    } catch {
      setError("Gagal terhubung ke server.");
    } finally {
      setSending(false);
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

          <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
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
            Belum ada kandidat yang lolos screening di Talent Pool.
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((candidate) => {
              const checked = selectedIds.includes(candidate.id);
              const meta = CANDIDATE_STATUS_META[candidate.status];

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
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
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
                      <span className="font-mono text-slate-500">
                        Asal: {candidate.projectCode}
                      </span>
                    </div>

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

      {/* Right: Outreach Composer */}
      <form
        onSubmit={handleInvite}
        className="lg:col-span-5 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-4 h-fit lg:sticky lg:top-6"
      >
        <div className="flex items-center gap-2">
          <Sparkles className="h-4.5 w-4.5 text-teal-700" />
          <h2 className="text-base font-bold text-slate-900">
            Undang ke Lowongan Baru
          </h2>
        </div>

        <p className="text-xs text-slate-600">
          Kirim pesan WhatsApp ke kandidat terpilih yang sudah terverifikasi agar langsung melamar ke proyek aktif.
        </p>

        <div className="rounded-xl bg-[#faf8f5] border border-slate-200/80 p-3 text-xs text-slate-700">
          Kandidat terpilih: <strong>{selectedIds.length}</strong> orang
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
                </option>
              ))
            )}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Pesan Tambahan (Opsional)
          </label>
          <textarea
            rows={3}
            value={customMessage}
            onChange={(e) => setCustomMessage(e.target.value)}
            placeholder="Kosongkan untuk menggunakan template undangan WhatsApp otomatis..."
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
              Mengirim Undangan...
            </>
          ) : (
            <>
              <Send className="h-4 w-4" />
              Kirim Undangan WhatsApp
            </>
          )}
        </button>
      </form>
    </div>
  );
}
