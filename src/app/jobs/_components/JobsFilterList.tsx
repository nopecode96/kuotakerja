"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowRight,
  Briefcase,
  ExternalLink,
  MapPin,
  MessageSquare,
  RotateCcw,
  Search,
} from "lucide-react";
import type { DocumentType } from "@prisma/client";
import {
  LocationAutocomplete,
  type LocationOptionValue,
} from "@/components/ui/location-autocomplete";
import { JOB_CATEGORIES } from "@/lib/regions";

export type PublicJobItem = {
  id: string;
  code: string;
  title: string;
  category: string | null;
  clientName: string | null;
  location: string | null;
  provinceId: string | null;
  regencyId: string | null;
  provinceName: string | null;
  regencyName: string | null;
  standardLocationLabel: string | null;
  placementLocations: Array<{
    provinceId: string;
    regencyId: string | null;
    label: string;
  }>;
  requiredDocuments: DocumentType[];
  availableSlotsCount: number;
  tenantName: string;
  waUrl: string;
};

type JobsFilterListProps = {
  jobs: PublicJobItem[];
  initialSearch?: string;
  initialCategory?: string;
  initialLocation?: LocationOptionValue | null;
};

export function JobsFilterList({
  jobs,
  initialSearch = "",
  initialCategory = "",
  initialLocation = null,
}: JobsFilterListProps) {
  const router = useRouter();
  const pathname = usePathname();

  const [search, setSearch] = useState(initialSearch);
  const [category, setCategory] = useState(initialCategory);
  const [locationFilter, setLocationFilter] =
    useState<LocationOptionValue | null>(initialLocation);

  function syncUrlParams(next: {
    q: string;
    category: string;
    loc: LocationOptionValue | null;
  }) {
    const sp = new URLSearchParams();
    if (next.q.trim()) sp.set("q", next.q.trim());
    if (next.category) sp.set("category", next.category);
    if (next.loc?.provinceId) {
      sp.set("provinceId", next.loc.provinceId);
      if (next.loc.regencyId) sp.set("regencyId", next.loc.regencyId);
      sp.set("loc", next.loc.label);
    }
    const qs = sp.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return jobs.filter((job) => {
      if (category && job.category !== category) {
        return false;
      }

      if (locationFilter) {
        const targetRegency = locationFilter.regencyId;
        const targetProvince = locationFilter.provinceId;

        if (targetRegency) {
          const matchesPrimary = job.regencyId === targetRegency;
          const matchesExtra = job.placementLocations.some(
            (pl) => pl.regencyId === targetRegency
          );
          if (!matchesPrimary && !matchesExtra) return false;
        } else if (targetProvince) {
          const matchesPrimary = job.provinceId === targetProvince;
          const matchesExtra = job.placementLocations.some(
            (pl) => pl.provinceId === targetProvince
          );
          if (!matchesPrimary && !matchesExtra) return false;
        }
      }

      if (!q) return true;
      return (
        job.code.toLowerCase().includes(q) ||
        job.title.toLowerCase().includes(q) ||
        (job.category?.toLowerCase().includes(q) ?? false) ||
        (job.clientName?.toLowerCase().includes(q) ?? false) ||
        (job.location?.toLowerCase().includes(q) ?? false) ||
        (job.standardLocationLabel?.toLowerCase().includes(q) ?? false) ||
        job.placementLocations.some((pl) =>
          pl.label.toLowerCase().includes(q)
        ) ||
        job.tenantName.toLowerCase().includes(q)
      );
    });
  }, [jobs, search, category, locationFilter]);

  const hasActiveFilters = Boolean(search.trim() || category || locationFilter);

  function resetFilters() {
    setSearch("");
    setCategory("");
    setLocationFilter(null);
    router.replace(pathname, { scroll: false });
  }

  return (
    <section className="space-y-4">
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-2xs space-y-4">
        <div className="grid gap-3 md:grid-cols-3">
          <div>
            <label
              htmlFor="jobs-search"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Cari Posisi, Kode, atau Klien
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="jobs-search"
                type="search"
                value={search}
                onChange={(e) => {
                  const val = e.target.value;
                  setSearch(val);
                  syncUrlParams({
                    q: val,
                    category,
                    loc: locationFilter,
                  });
                }}
                placeholder="Contoh: Satpam, #SATPAM-BDG, Driver..."
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white pl-9 pr-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="jobs-category"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Kategori Pekerjaan
            </label>
            <select
              id="jobs-category"
              value={category}
              onChange={(e) => {
                const nextCat = e.target.value;
                setCategory(nextCat);
                syncUrlParams({
                  q: search,
                  category: nextCat,
                  loc: locationFilter,
                });
              }}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            >
              <option value="">Semua Kategori</option>
              {JOB_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <LocationAutocomplete
            id="jobs-location-autocomplete"
            label="Filter Lokasi Penempatan"
            placeholder="Ketik kota atau provinsi (misal Bandung)..."
            value={locationFilter}
            onChange={(nextLoc) => {
              setLocationFilter(nextLoc);
              syncUrlParams({
                q: search,
                category,
                loc: nextLoc,
              });
            }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <p className="text-xs font-medium text-slate-600">
            Menampilkan{" "}
            <span className="font-bold text-slate-900">{filtered.length}</span>{" "}
            dari {jobs.length} lowongan aktif
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Filter
            </button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
          {jobs.length === 0
            ? "Belum ada lowongan aktif saat ini."
            : "Tidak ada lowongan yang cocok dengan filter lokasi atau kategori yang dipilih."}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {filtered.map((project) => {
            const displayLocations =
              project.placementLocations.length > 0
                ? project.placementLocations.map((pl) => pl.label)
                : project.standardLocationLabel
                  ? [project.standardLocationLabel]
                  : project.location
                    ? [project.location]
                    : [];

            return (
              <article
                key={project.id}
                className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md bg-[#faf8f5] border border-slate-200 px-2.5 py-0.5 font-mono text-xs font-bold text-slate-800">
                        {project.code}
                      </span>
                      {project.category && (
                        <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800">
                          {project.category}
                        </span>
                      )}
                    </div>
                    <span className="text-xs font-medium text-teal-700">
                      {project.tenantName}
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-slate-900">
                    <Link
                      href={`/jobs/${project.id}`}
                      className="hover:text-emerald-700 transition-colors"
                    >
                      {project.title}
                    </Link>
                  </h3>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-600">
                    {project.clientName && (
                      <span className="inline-flex items-center gap-1">
                        <Briefcase className="h-3.5 w-3.5 text-slate-400" />
                        Penempatan: {project.clientName}
                      </span>
                    )}
                    {project.availableSlotsCount > 0 && (
                      <span className="text-emerald-700 font-semibold">
                        {project.availableSlotsCount} slot interview tersedia
                      </span>
                    )}
                  </div>

                  {displayLocations.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {displayLocations.map((locLabel) => (
                        <span
                          key={locLabel}
                          className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-[#faf8f5] px-2.5 py-0.5 text-[11px] font-medium text-slate-700"
                        >
                          <MapPin className="h-3 w-3 text-emerald-600 shrink-0" />
                          {locLabel}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {project.requiredDocuments.map((doc) => (
                      <span
                        key={doc}
                        className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                      >
                        {doc}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 xs:grid-cols-2 gap-2 pt-1">
                  <Link
                    href={`/jobs/${project.id}`}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Detail Lowongan
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  <a
                    href={project.waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <MessageSquare className="h-4 w-4" />
                    Lamar via WA
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
