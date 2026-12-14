"use client";

import { useMemo, useState } from "react";
import type { CandidateStatus } from "@prisma/client";
import { MapPin, Sparkles, Users } from "lucide-react";
import {
  LocationAutocomplete,
  type LocationOptionValue,
} from "@/components/ui/location-autocomplete";
import { CANDIDATE_STATUS_META } from "@/lib/format";
import { matchesCandidateLocationFilter } from "@/lib/location-badges";
import { JOB_CATEGORIES } from "@/lib/regions";

export type AdminCandidateDirectoryItem = {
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
    label: string;
  }>;
  status: CandidateStatus;
  inTalentPool: boolean;
  aiMatchScore: number | null;
  tenantName: string;
  projectCode: string;
  projectTitle: string;
  projectCategory: string | null;
};

const ADMIN_STATUS_OPTIONS: Array<{
  value: "ALL" | CandidateStatus;
  label: string;
}> = [
  { value: "ALL", label: "Semua Status" },
  { value: "WARM_POOL", label: "Warm Talent Pool" },
  { value: "VERIFIED", label: "Dokumen Valid (AI)" },
  { value: "INTERVIEW_SCHEDULED", label: "Jadwal Terkunci" },
  { value: "SHORTLISTED", label: "Shortlist Klien" },
  { value: "HIRED", label: "Diterima Kerja" },
  { value: "PENDING_DOCUMENTS", label: "Unggah Dokumen" },
  { value: "DOCUMENTS_FAILED", label: "Dokumen Ditolak" },
  { value: "KNOCKOUT_FAILED", label: "Tidak Lolos Syarat" },
];

export function AdminCandidatesClient({
  initialCandidates,
  tenantNames,
}: {
  initialCandidates: AdminCandidateDirectoryItem[];
  tenantNames: string[];
}) {
  const [locationFilter, setLocationFilter] =
    useState<LocationOptionValue | null>(null);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | CandidateStatus>(
    "ALL"
  );
  const [tenantFilter, setTenantFilter] = useState("");
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return initialCandidates.filter((c) => {
      if (statusFilter !== "ALL" && c.status !== statusFilter) return false;
      if (categoryFilter && c.projectCategory !== categoryFilter) return false;
      if (tenantFilter && c.tenantName !== tenantFilter) return false;
      if (!matchesCandidateLocationFilter(c, locationFilter)) return false;
      if (q) {
        const hay = [
          c.fullName ?? "",
          c.waProfileName ?? "",
          c.waPhone,
          c.projectCode,
          c.projectTitle,
          c.domicile ?? "",
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    categoryFilter,
    initialCandidates,
    locationFilter,
    search,
    statusFilter,
    tenantFilter,
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Global Talent Pool &amp; Kandidat Lintas Agensi
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Telusuri kandidat di seluruh workspace berdasarkan wilayah domisili/penempatan, kategori pekerjaan, agensi, dan status pipeline.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3.5 py-1.5 text-xs font-semibold text-emerald-800">
          <Users className="h-3.5 w-3.5" />
          {filtered.length} / {initialCandidates.length} kandidat
        </span>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs grid gap-3 md:grid-cols-2 lg:grid-cols-5">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nama, WA, atau kode proyek..."
          className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900"
        />

        <LocationAutocomplete
          id="admin-pool-location"
          placeholder="Domisili / preferensi..."
          value={locationFilter}
          onChange={setLocationFilter}
        />

        <select
          aria-label="Filter kategori pekerjaan"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
        >
          <option value="">Semua Kategori</option>
          {JOB_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter agensi tenant"
          value={tenantFilter}
          onChange={(e) => setTenantFilter(e.target.value)}
          className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
        >
          <option value="">Semua Agensi</option>
          {tenantNames.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter status kandidat"
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as "ALL" | CandidateStatus)
          }
          className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
        >
          {ADMIN_STATUS_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {/* Candidate Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Tidak ada kandidat yang cocok dengan filter yang dipilih.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((c) => {
            const meta = CANDIDATE_STATUS_META[c.status];
            return (
              <div
                key={c.id}
                className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">
                      {c.fullName || c.waProfileName || c.waPhone}
                    </p>
                    <p className="text-xs text-slate-500 font-mono">
                      {c.waPhone}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}
                  >
                    {meta.label}
                  </span>
                </div>

                <p className="text-xs text-slate-700">
                  <span className="font-semibold">{c.tenantName}</span> ·{" "}
                  <span className="font-mono text-slate-600">
                    {c.projectCode}
                  </span>
                </p>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {c.domicile && (
                    <span className="inline-flex items-center gap-1 text-emerald-800 font-medium">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      {c.domicile}
                    </span>
                  )}
                  {typeof c.aiMatchScore === "number" && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 border border-teal-200 px-2 py-0.5 font-semibold text-teal-800">
                      <Sparkles className="h-3 w-3" />
                      AI {c.aiMatchScore}/100
                    </span>
                  )}
                  {c.inTalentPool && (
                    <span className="rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 font-semibold text-amber-800">
                      Talent Pool
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
