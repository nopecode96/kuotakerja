import { Suspense } from "react";
import { connection } from "next/server";
import { Loader2 } from "lucide-react";
import { requireDashboardTenant } from "@/lib/tenant";
import { NewProjectForm } from "./_components/NewProjectForm";

function getTomorrowWibDefaults() {
  const now = new Date();
  const wibOffsetMs = 7 * 60 * 60 * 1000;
  const wibNow = new Date(now.getTime() + wibOffsetMs);
  const tomorrow = new Date(
    Date.UTC(
      wibNow.getUTCFullYear(),
      wibNow.getUTCMonth(),
      wibNow.getUTCDate() + 1
    )
  );
  const yyyy = tomorrow.getUTCFullYear();
  const mm = String(tomorrow.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(tomorrow.getUTCDate()).padStart(2, "0");
  return {
    start: `${yyyy}-${mm}-${dd}T09:00`,
    end: `${yyyy}-${mm}-${dd}T10:00`,
  };
}

async function NewProjectContent() {
  await connection();
  const tenant = await requireDashboardTenant();
  const defaults = getTomorrowWibDefaults();

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
          Proyek Lowongan
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Buat Proyek Rekrutmen Baru
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Atur kode WhatsApp, kategori, lokasi wilayah, syarat mutlak, dokumen wajib AI Vision, dan slot wawancara.
        </p>
      </div>

      <NewProjectForm
        tenantId={tenant.id}
        defaultTomorrowStart={defaults.start}
        defaultTomorrowEnd={defaults.end}
      />
    </div>
  );
}

export default function NewProjectPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center gap-2 text-sm text-slate-600 py-8">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
          <span>Memuat formulir proyek...</span>
        </div>
      }
    >
      <NewProjectContent />
    </Suspense>
  );
}
