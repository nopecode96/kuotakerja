"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Building2, Loader2, Plus } from "lucide-react";
import {
  LocationAutocomplete,
  type LocationOptionValue,
} from "@/components/ui/location-autocomplete";

export function CreateTenantForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [waPhoneNumberId, setWaPhoneNumberId] = useState("");
  const [waDisplayNumber, setWaDisplayNumber] = useState("");
  const [initialCredits, setInitialCredits] = useState(100);
  const [tenantLocation, setTenantLocation] =
    useState<LocationOptionValue | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/tenants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "CREATE_TENANT",
          name,
          slug,
          email,
          password,
          waPhoneNumberId,
          waDisplayNumber,
          initialCredits: Number(initialCredits),
          headquartersLabel: tenantLocation?.label || undefined,
          provinceId: tenantLocation?.provinceId || undefined,
          regencyId: tenantLocation?.regencyId || undefined,
          districtId: tenantLocation?.districtId || undefined,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Gagal mendaftarkan tenant baru.");
        return;
      }
      router.push("/admin/tenants");
      router.refresh();
    } catch {
      setError("Gagal menghubungi server admin.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-2xs space-y-5 max-w-3xl"
    >
      <div className="flex items-center gap-2.5 pb-2 border-b border-slate-100">
        <Building2 className="h-5 w-5 text-emerald-700" />
        <h2 className="text-lg font-bold text-slate-900">
          Profil &amp; Kredensial Agensi Baru
        </h2>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Nama Perusahaan / Agensi
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="PT Karya Mandiri Outsourcing"
            className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Slug Unik
          </label>
          <input
            type="text"
            required
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder="karya-mandiri"
            className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-mono text-slate-900"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Kredit Awal
          </label>
          <input
            type="number"
            min={0}
            value={initialCredits}
            onChange={(e) => setInitialCredits(Number(e.target.value))}
            className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Email Login Workspace
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="ops@karyamandiri.id"
            className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Kata Sandi Awal (min. 6 karakter)
          </label>
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Kata sandi login agensi"
            className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            WhatsApp Cloud Phone Number ID
          </label>
          <input
            type="text"
            required
            value={waPhoneNumberId}
            onChange={(e) => setWaPhoneNumberId(e.target.value)}
            placeholder="mock-phone-002 atau ID Meta"
            className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-mono text-slate-900"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Nomor Display WhatsApp (62...)
          </label>
          <input
            type="text"
            required
            value={waDisplayNumber}
            onChange={(e) => setWaDisplayNumber(e.target.value)}
            placeholder="6281234567899"
            className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-mono text-slate-900"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Wilayah Kantor Operasional
          </label>
          <LocationAutocomplete
            id="admin-create-tenant-location"
            placeholder="Cari kota / kabupaten / provinsi kantor agensi..."
            value={tenantLocation}
            onChange={setTenantLocation}
          />
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex items-center justify-end gap-3 pt-2">
        <button
          type="button"
          onClick={() => router.push("/admin/tenants")}
          className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          Batal
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
        >
          {submitting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Plus className="h-4 w-4" />
          )}
          Daftarkan Tenant
        </button>
      </div>
    </form>
  );
}
