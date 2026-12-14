"use client";

import { useState } from "react";
import Link from "next/link";
import type { DocumentType, ProjectStatus } from "@prisma/client";
import {
  CalendarClock,
  Check,
  Copy,
  ExternalLink,
  MapPin,
  Pause,
  Pencil,
  Play,
  Plus,
  Users,
  XCircle,
} from "lucide-react";
import { PROJECT_STATUS_META } from "@/lib/format";

export type ProjectListItem = {
  id: string;
  code: string;
  title: string;
  category: string | null;
  clientName: string | null;
  location: string | null;
  placementLocations: string[];
  description: string | null;
  status: ProjectStatus;
  requiredDocuments: DocumentType[];
  shortlistToken: string;
  shortlistUrl: string;
  waMeLink: string;
  totalCandidates: number;
  verifiedOrScheduledCount: number;
  availableSlotsCount: number;
  bookedSlotsCount: number;
};

type ProjectsListClientProps = {
  initialProjects: ProjectListItem[];
};

const STATUS_OPTIONS: Array<{ value: "ALL" | ProjectStatus; label: string }> = [
  { value: "ALL", label: "Semua Status" },
  { value: "ACTIVE", label: "Aktif" },
  { value: "PAUSED", label: "Dijeda" },
  { value: "DRAFT", label: "Draf" },
  { value: "CLOSED", label: "Ditutup" },
];

export function ProjectsListClient({
  initialProjects,
}: ProjectsListClientProps) {
  const [projects, setProjects] = useState<ProjectListItem[]>(initialProjects);
  const [statusFilter, setStatusFilter] = useState<"ALL" | ProjectStatus>("ALL");
  const [search, setSearch] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const filtered = projects.filter((p) => {
    const matchesStatus = statusFilter === "ALL" || p.status === statusFilter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      p.code.toLowerCase().includes(q) ||
      p.title.toLowerCase().includes(q) ||
      (p.category?.toLowerCase().includes(q) ?? false) ||
      (p.clientName?.toLowerCase().includes(q) ?? false) ||
      (p.location?.toLowerCase().includes(q) ?? false);
    return matchesStatus && matchesSearch;
  });

  async function handleCopyLink(projectId: string, url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(projectId);
      setTimeout(() => setCopiedId((prev) => (prev === projectId ? null : prev)), 2000);
    } catch {
      // Fallback ignored in non-HTTPS environments
    }
  }

  async function handleStatusChange(projectId: string, nextStatus: ProjectStatus) {
    setUpdatingId(projectId);
    try {
      const res = await fetch(`/api/projects/${projectId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!res.ok) return;
      setProjects((prev) =>
        prev.map((p) => (p.id === projectId ? { ...p, status: nextStatus } : p))
      );
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Filter Controls (Select + Search, no top tabs) */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs">
        <div className="flex flex-col sm:flex-row gap-3 flex-1">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kode (#SATPAM), judul, klien, atau kota..."
            className="w-full sm:max-w-xs min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
          />
          <select
            aria-label="Filter status proyek"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as "ALL" | ProjectStatus)
            }
            className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <Link
          href="/projects/new"
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" />
          Proyek Baru
        </Link>
      </div>

      {/* Project Cards */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center space-y-2">
          <p className="text-sm font-medium text-slate-700">
            Tidak ada proyek yang sesuai filter.
          </p>
          <p className="text-xs text-slate-500">
            Ubah filter atau buat proyek rekrutmen baru.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {filtered.map((project) => {
            const meta = PROJECT_STATUS_META[project.status];
            const isCopied = copiedId === project.id;
            const isUpdating = updatingId === project.id;

            return (
              <article
                key={project.id}
                className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-[#faf8f5] border border-slate-200 px-2.5 py-0.5 font-mono text-xs font-bold text-slate-800">
                          {project.code}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                        {project.category && (
                          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800">
                            {project.category}
                          </span>
                        )}
                      </div>
                      <h2 className="text-base font-bold text-slate-900">
                        {project.title}
                      </h2>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                        {project.clientName && (
                          <span>Klien: {project.clientName}</span>
                        )}
                        {project.location && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-slate-400" />
                            {project.location}
                          </span>
                        )}
                      </div>
                      {project.placementLocations.length > 1 && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {project.placementLocations.map((loc) => (
                            <span
                              key={loc}
                              className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-700"
                            >
                              <MapPin className="h-2.5 w-2.5 text-emerald-600" />
                              {loc}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Required Docs */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-medium text-slate-500 mr-1">
                      Dokumen:
                    </span>
                    {project.requiredDocuments.map((doc) => (
                      <span
                        key={doc}
                        className="rounded-md bg-teal-50 border border-teal-200/70 px-2 py-0.5 text-[11px] font-semibold text-teal-800"
                      >
                        {doc}
                      </span>
                    ))}
                  </div>

                  {/* Metrics Row */}
                  <div className="grid grid-cols-2 gap-2.5 rounded-xl bg-[#faf8f5] border border-slate-200/70 p-3 text-xs">
                    <div className="flex items-center gap-2">
                      <Users className="h-4 w-4 text-teal-700 shrink-0" />
                      <div>
                        <p className="font-bold text-slate-900">
                          {project.totalCandidates} Pelamar
                        </p>
                        <p className="text-slate-500">
                          {project.verifiedOrScheduledCount} lolos AI
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <CalendarClock className="h-4 w-4 text-emerald-700 shrink-0" />
                      <div>
                        <p className="font-bold text-slate-900">
                          {project.availableSlotsCount} Slot Kosong
                        </p>
                        <p className="text-slate-500">
                          {project.bookedSlotsCount} terisi
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="space-y-2.5 pt-3 border-t border-slate-100">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyLink(project.id, project.waMeLink)}
                      className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                    >
                      {isCopied ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          Tersalin!
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Salin Link wa.me
                        </>
                      )}
                    </button>

                    <Link
                      href={`/projects/${project.id}/slots`}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <CalendarClock className="h-3.5 w-3.5 text-teal-700" />
                      Kelola Slot
                    </Link>

                    <Link
                      href={`/projects/${project.id}/edit`}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Pencil className="h-3.5 w-3.5 text-emerald-700" />
                      Edit
                    </Link>

                    <Link
                      href={project.shortlistUrl}
                      target="_blank"
                      className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Shortlist Klien
                      <ExternalLink className="h-3.5 w-3.5 text-slate-500" />
                    </Link>
                  </div>

                  {/* Status Controls */}
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {project.status !== "ACTIVE" && (
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() => handleStatusChange(project.id, "ACTIVE")}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-emerald-200 px-2.5 py-1 font-medium text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
                      >
                        <Play className="h-3 w-3" />
                        Aktifkan
                      </button>
                    )}
                    {project.status === "ACTIVE" && (
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() => handleStatusChange(project.id, "PAUSED")}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-amber-200 px-2.5 py-1 font-medium text-amber-800 hover:bg-amber-50 disabled:opacity-50"
                      >
                        <Pause className="h-3 w-3" />
                        Jeda
                      </button>
                    )}
                    {project.status !== "CLOSED" && (
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() => handleStatusChange(project.id, "CLOSED")}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                      >
                        <XCircle className="h-3 w-3" />
                        Tutup
                      </button>
                    )}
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
