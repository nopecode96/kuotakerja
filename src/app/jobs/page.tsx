import { Suspense } from "react";
import { headers } from "next/headers";
import Link from "next/link";
import { connection } from "next/server";
import { ProjectStatus, SlotStatus } from "@prisma/client";
import { Loader2 } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import type { LocationOptionValue } from "@/components/ui/location-autocomplete";
import { getPortalUrls } from "@/lib/domains";
import { prisma } from "@/lib/prisma";
import {
  formatStandardLocationLabel,
  resolveRegionSelection,
} from "@/lib/regions";
import { buildWaMeLink } from "@/lib/whatsapp";
import {
  JobsFilterList,
  type PublicJobItem,
} from "./_components/JobsFilterList";
import { JobsTokenLookup } from "./_components/JobsTokenLookup";

type JobsSearchParams = {
  q?: string;
  category?: string;
  provinceId?: string;
  regencyId?: string;
  loc?: string;
};

async function JobsPortalContent({
  searchParams,
}: {
  searchParams: Promise<JobsSearchParams>;
}) {
  await connection();
  const [sp, hdrs] = await Promise.all([searchParams, headers()]);
  const urls = getPortalUrls(hdrs);

  const initialRegion =
    sp.provinceId || sp.regencyId
      ? await resolveRegionSelection({
          provinceId: sp.provinceId ?? null,
          regencyId: sp.regencyId ?? null,
        })
      : null;

  const initialLocation: LocationOptionValue | null =
    initialRegion?.provinceId
      ? {
          provinceId: initialRegion.provinceId,
          regencyId: initialRegion.regencyId,
          districtId: initialRegion.districtId,
          label: sp.loc || initialRegion.locationLabel || "",
        }
      : null;

  const activeProjects = await prisma.project.findMany({
    where: { status: ProjectStatus.ACTIVE },
    orderBy: { createdAt: "desc" },
    take: 80,
    include: {
      tenant: {
        select: { name: true, waDisplayNumber: true },
      },
      province: { select: { name: true } },
      regency: { select: { name: true } },
      placementLocations: {
        select: {
          provinceId: true,
          regencyId: true,
          label: true,
        },
      },
      interviewSlots: {
        where: { status: SlotStatus.AVAILABLE, startTime: { gt: new Date() } },
        select: { id: true },
      },
    },
  });

  const jobItems: PublicJobItem[] = activeProjects.map((project) => ({
    id: project.id,
    code: project.code,
    title: project.title,
    category: project.category,
    clientName: project.clientName,
    location: project.location,
    provinceId: project.provinceId,
    regencyId: project.regencyId,
    provinceName: project.province?.name ?? null,
    regencyName: project.regency?.name ?? null,
    standardLocationLabel:
      formatStandardLocationLabel({
        regencyName: project.regency?.name,
        provinceName: project.province?.name,
      }) || null,
    placementLocations: project.placementLocations,
    requiredDocuments: project.requiredDocuments,
    availableSlotsCount: project.interviewSlots.length,
    tenantName: project.tenant.name,
    waUrl: buildWaMeLink(project.tenant.waDisplayNumber, project.code),
  }));

  return (
    <main className="min-h-screen bg-[#faf8f5] text-slate-900 py-8 sm:py-10 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-7xl space-y-8">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <Link href={urls.apex}>
            <BrandLogo size="md" subtitle="Portal Pelamar Kerja" />
          </Link>
          <Link
            href={urls.apex}
            className="text-sm font-semibold text-slate-600 hover:text-slate-900"
          >
            Tentang KuotaKerja →
          </Link>
        </header>

        <section className="space-y-3">
          <span className="inline-block rounded-full bg-emerald-50 border border-emerald-200 px-3.5 py-1 text-xs font-semibold text-emerald-800">
            Tanpa Install Aplikasi · Tanpa Buat Akun
          </span>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900">
            Lamar Kerja &amp; Pilih Jadwal Interview Mandiri
          </h1>
          <p className="text-base text-slate-600 max-w-3xl leading-relaxed">
            Sudah menerima tautan pribadi di WhatsApp? Tempel token Anda di bawah ini, atau cari lowongan aktif di seluruh Indonesia berdasarkan kota, provinsi, dan kategori posisi.
          </p>
        </section>

        <JobsTokenLookup />

        <div className="space-y-4">
          <h2 className="text-lg font-bold text-slate-900">
            Lowongan Aktif Tersedia ({jobItems.length})
          </h2>
          <JobsFilterList
            jobs={jobItems}
            initialSearch={sp.q ?? ""}
            initialCategory={sp.category ?? ""}
            initialLocation={initialLocation}
          />
        </div>
      </div>
    </main>
  );
}

export default function JobsPortalPage({
  searchParams,
}: {
  searchParams: Promise<JobsSearchParams>;
}) {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#faf8f5] flex items-center justify-center p-6">
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
            <span>Memuat portal pelamar...</span>
          </div>
        </main>
      }
    >
      <JobsPortalContent searchParams={searchParams} />
    </Suspense>
  );
}
