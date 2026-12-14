import { Suspense } from "react";
import { connection } from "next/server";
import { Loader2 } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { formatStandardLocationLabel } from "@/lib/regions";
import { requireDashboardTenant } from "@/lib/tenant";
import { TenantSettingsForm } from "./_components/TenantSettingsForm";

async function SettingsContent() {
  await connection();
  const baseTenant = await requireDashboardTenant();

  const tenant = await prisma.tenant.findUniqueOrThrow({
    where: { id: baseTenant.id },
    include: {
      province: { select: { name: true } },
      regency: { select: { name: true } },
      district: { select: { name: true } },
    },
  });

  const resolvedLabel =
    formatStandardLocationLabel({
      districtName: tenant.district?.name,
      regencyName: tenant.regency?.name,
      provinceName: tenant.province?.name,
    }) ||
    tenant.headquartersLabel ||
    "";

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
          Profil Perusahaan
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Pengaturan Agensi &amp; Lokasi Operasional
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Perbarui nama perusahaan, nomor WhatsApp resmi, dan kota operasional berbasis master wilayah Indonesia.
        </p>
      </div>

      <TenantSettingsForm
        initialTenant={{
          id: tenant.id,
          name: tenant.name,
          slug: tenant.slug,
          email: tenant.email,
          waPhoneNumberId: tenant.waPhoneNumberId,
          waDisplayNumber: tenant.waDisplayNumber,
          headquartersLabel: tenant.headquartersLabel,
          pdpRetentionDays: tenant.pdpRetentionDays,
          dedupWindowDays: tenant.dedupWindowDays,
          lowCreditThreshold: tenant.lowCreditThreshold,
          primaryLocation: tenant.provinceId
            ? {
                provinceId: tenant.provinceId,
                regencyId: tenant.regencyId,
                districtId: tenant.districtId,
                label: resolvedLabel,
              }
            : null,
        }}
      />
    </div>
  );
}

export default function TenantSettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center gap-2 text-sm text-slate-600 py-8">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
          <span>Memuat pengaturan agensi...</span>
        </div>
      }
    >
      <SettingsContent />
    </Suspense>
  );
}
