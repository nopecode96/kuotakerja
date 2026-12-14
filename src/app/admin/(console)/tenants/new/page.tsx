import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { CreateTenantForm } from "./_components/CreateTenantForm";

export default function AdminNewTenantPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Tambah Tenant Agensi Baru
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Buat workspace agensi baru, atur routing WhatsApp Cloud API, dan alokasikan saldo kredit perdana.
          </p>
        </div>
        <Link
          href="/admin/tenants"
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Daftar Tenant
        </Link>
      </div>

      <CreateTenantForm />
    </div>
  );
}
