import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Loader2 } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { formatStandardLocationLabel } from "@/lib/regions";
import { requireDashboardTenant } from "@/lib/tenant";
import { EditProjectForm } from "./_components/EditProjectForm";

async function EditProjectContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const [tenant, { id }] = await Promise.all([
    requireDashboardTenant(),
    params,
  ]);

  const project = await prisma.project.findFirst({
    where: { id, tenantId: tenant.id },
    include: {
      province: { select: { name: true } },
      regency: { select: { name: true } },
      district: { select: { name: true } },
      placementLocations: {
        select: {
          provinceId: true,
          regencyId: true,
          districtId: true,
          label: true,
        },
      },
    },
  });

  if (!project) {
    notFound();
  }

  const primaryLabel =
    formatStandardLocationLabel({
      districtName: project.district?.name,
      regencyName: project.regency?.name,
      provinceName: project.province?.name,
    }) ||
    project.location ||
    "";

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
          Edit Proyek Lowongan
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Perbarui Lowongan &amp; Lokasi Penempatan
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Sesuaikan kategori, nama klien, lokasi utama, atau daftar multi-lokasi penempatan.
        </p>
      </div>

      <EditProjectForm
        project={{
          id: project.id,
          code: project.code,
          title: project.title,
          category: project.category,
          clientName: project.clientName,
          location: project.location,
          primaryLocation: project.provinceId
            ? {
                provinceId: project.provinceId,
                regencyId: project.regencyId,
                districtId: project.districtId,
                label: primaryLabel,
              }
            : null,
          placementLocations: project.placementLocations.map((pl) => ({
            provinceId: pl.provinceId,
            regencyId: pl.regencyId,
            districtId: pl.districtId,
            label: pl.label,
          })),
          description: project.description,
          requiredDocuments: project.requiredDocuments,
        }}
      />
    </div>
  );
}

export default function EditProjectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex items-center gap-2 text-sm text-slate-600 py-8">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
          <span>Memuat editor proyek...</span>
        </div>
      }
    >
      <EditProjectContent params={params} />
    </Suspense>
  );
}
