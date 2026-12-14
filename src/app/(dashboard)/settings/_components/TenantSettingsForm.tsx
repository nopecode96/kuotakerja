"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Loader2, Save, ShieldCheck } from "lucide-react";
import {
  LocationAutocomplete,
  type LocationOptionValue,
} from "@/components/ui/location-autocomplete";

type TenantSettingsFormProps = {
  initialTenant: {
    id: string;
    name: string;
    slug: string;
    email: string | null;
    waPhoneNumberId: string;
    waDisplayNumber: string;
    headquartersLabel: string | null;
    primaryLocation: LocationOptionValue | null;
    pdpRetentionDays: number;
    dedupWindowDays: number;
    lowCreditThreshold: number;
  };
};

export function TenantSettingsForm({ initialTenant }: TenantSettingsFormProps) {
  const router = useRouter();
  const [name, setName] = useState(initialTenant.name);
  const [waDisplayNumber, setWaDisplayNumber] = useState(
    initialTenant.waDisplayNumber
  );
  const [primaryLocation, setPrimaryLocation] =
    useState<LocationOptionValue | null>(initialTenant.primaryLocation);
  const [headquartersLabel, setHeadquartersLabel] = useState(
    initialTenant.headquartersLabel ?? ""
  );
  const [pdpRetentionDays, setPdpRetentionDays] = useState(
    initialTenant.pdpRetentionDays
  );
  const [dedupWindowDays, setDedupWindowDays] = useState(
    initialTenant.dedupWindowDays
  );
  const [lowCreditThreshold, setLowCreditThreshold] = useState(
    initialTenant.lowCreditThreshold
  );
  const [saving, setSaving] = useState(false);
  const [runningCleanup, setRunningCleanup] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSaving(true);

    try {
      const [settingsRes, pdpRes] = await Promise.all([
        fetch("/api/tenant/settings", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            waDisplayNumber: waDisplayNumber.trim(),
            headquartersLabel: headquartersLabel.trim() || null,
            provinceId: primaryLocation?.provinceId ?? null,
            regencyId: primaryLocation?.regencyId ?? null,
            districtId: primaryLocation?.districtId ?? null,
          }),
        }),
        fetch("/api/tenant/pdp", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "UPDATE_POLICY",
            pdpRetentionDays: Number(pdpRetentionDays),
            dedupWindowDays: Number(dedupWindowDays),
            lowCreditThreshold: Number(lowCreditThreshold),
          }),
        }),
      ]);

      const settingsJson = (await settingsRes.json()) as { error?: string };
      const pdpJson = (await pdpRes.json()) as { error?: string };

      if (!settingsRes.ok || !pdpRes.ok) {
        setError(
          settingsJson.error ||
            pdpJson.error ||
            "Gagal menyimpan pengaturan agensi."
        );
        return;
      }
      setSuccess(
        "Profil agensi, lokasi kantor, dan kebijakan UU PDP / kuota berhasil diperbarui."
      );
      router.refresh();
    } catch {
      setError("Gagal terhubung ke server.");
    } finally {
      setSaving(false);
    }
  }

  async function handleRunRetentionCleanup() {
    setError(null);
    setSuccess(null);
    setRunningCleanup(true);
    try {
      const res = await fetch("/api/tenant/pdp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "RUN_RETENTION_CLEANUP" }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        anonymizedCount?: number;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setError(json.error || "Gagal menjalankan retensi data UU PDP.");
        return;
      }
      setSuccess(
        `Pembersihan retensi UU PDP selesai: ${json.anonymizedCount ?? 0} data pelamar kedaluwarsa dianonimkan.`
      );
      router.refresh();
    } finally {
      setRunningCleanup(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5 max-w-5xl">
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Identitas &amp; Lokasi Operasional Agensi
            </h2>
            <p className="text-xs text-slate-500">
              Slug workspace: <span className="font-mono">{initialTenant.slug}</span>
            </p>
          </div>
          {initialTenant.email && (
            <span className="text-xs text-slate-500">{initialTenant.email}</span>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Nama Perusahaan / Agensi <span className="text-rose-600">*</span>
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Nomor WhatsApp Bisnis (`wa.me`) <span className="text-rose-600">*</span>
          </label>
          <input
            type="text"
            required
            value={waDisplayNumber}
            onChange={(e) => setWaDisplayNumber(e.target.value)}
            placeholder="6281234567890"
            className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 font-mono text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
          />
        </div>

        <LocationAutocomplete
          id="tenant-hq-location"
          label="Lokasi Kantor Pusat / Operasional (Master Wilayah)"
          placeholder="Ketik kota, kabupaten, atau kecamatan kantor Anda..."
          includeDistricts
          value={primaryLocation}
          onChange={(next) => {
            setPrimaryLocation(next);
            if (next?.label) {
              setHeadquartersLabel(next.label);
            }
          }}
        />

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Alamat Lengkap Kantor / Catatan Wilayah
          </label>
          <input
            type="text"
            value={headquartersLabel}
            onChange={(e) => setHeadquartersLabel(e.target.value)}
            placeholder="Otomatis terisi dari master wilayah, dapat ditambah nama gedung"
            className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
          />
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
          <ShieldCheck className="h-4.5 w-4.5 text-emerald-700" />
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Kebijakan UU PDP, Deduplikasi Kuota &amp; Peringatan Saldo
            </h2>
            <p className="text-xs text-slate-500">
              Atur masa simpan data pelamar sesuai UU No. 27/2022 PDP dan jendela deduplikasi pelamar unik.
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Retensi Data UU PDP (Hari)
            </label>
            <input
              type="number"
              min={30}
              max={3650}
              value={pdpRetentionDays}
              onChange={(e) => setPdpRetentionDays(Number(e.target.value))}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Deduplikasi Pelamar (Hari)
            </label>
            <input
              type="number"
              min={0}
              max={365}
              value={dedupWindowDays}
              onChange={(e) => setDedupWindowDays(Number(e.target.value))}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Ambang Alert Kuota Menipis
            </label>
            <input
              type="number"
              min={0}
              max={10000}
              value={lowCreditThreshold}
              onChange={(e) => setLowCreditThreshold(Number(e.target.value))}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
            />
          </div>
        </div>

        <button
          type="button"
          disabled={runningCleanup}
          onClick={handleRunRetentionCleanup}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-[#faf8f5] px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
        >
          {runningCleanup
            ? "Menjalankan Anonimisasi..."
            : "Jalankan Anonimisasi Data Kedaluwarsa Sekarang"}
        </button>
      </section>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
          <span>{success}</span>
        </div>
      )}

      <button
        type="submit"
        disabled={saving}
        className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
      >
        {saving ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Menyimpan...
          </>
        ) : (
          <>
            <Save className="h-4 w-4" />
            Simpan Pengaturan Agensi
          </>
        )}
      </button>
    </form>
  );
}
