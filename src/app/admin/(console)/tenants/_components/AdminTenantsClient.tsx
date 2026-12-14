"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Coins,
  Loader2,
  MapPin,
  Plus,
  Search,
} from "lucide-react";
import { formatWibDateTimeShort } from "@/lib/format";

export type AdminTenantDirectoryItem = {
  id: string;
  name: string;
  slug: string;
  email: string | null;
  waPhoneNumberId: string;
  waDisplayNumber: string;
  headquartersLabel: string | null;
  creditBalance: number;
  lowCreditThreshold: number;
  projectCount: number;
  candidateCount: number;
  createdAt: string;
};

export function AdminTenantsClient({
  initialTenants,
}: {
  initialTenants: AdminTenantDirectoryItem[];
}) {
  const [tenants, setTenants] =
    useState<AdminTenantDirectoryItem[]>(initialTenants);
  const [query, setQuery] = useState("");
  const [busyTenantId, setBusyTenantId] = useState<string | null>(null);
  const [customAmounts, setCustomAmounts] = useState<Record<string, string>>(
    {}
  );
  const [customNotes, setCustomNotes] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return tenants;
    return tenants.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.slug.toLowerCase().includes(q) ||
        (t.email ?? "").toLowerCase().includes(q) ||
        t.waPhoneNumberId.toLowerCase().includes(q) ||
        (t.headquartersLabel ?? "").toLowerCase().includes(q)
    );
  }, [query, tenants]);

  async function refreshTenants() {
    const res = await fetch("/api/admin/tenants");
    if (!res.ok) return;
    const data = (await res.json()) as {
      tenants: AdminTenantDirectoryItem[];
    };
    setTenants(data.tenants);
  }

  async function handleTopup(
    tenant: AdminTenantDirectoryItem,
    amount: number,
    description?: string
  ) {
    if (!Number.isFinite(amount) || amount <= 0) {
      setFeedback({
        type: "err",
        text: "Jumlah kredit top-up harus lebih dari 0.",
      });
      return;
    }

    setBusyTenantId(tenant.id);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/tenants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "TOPUP_TENANT",
          tenantId: tenant.id,
          amount,
          description:
            description?.trim() ||
            `Alokasi Kredit Admin untuk ${tenant.name} (+${amount})`,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({
          type: "err",
          text: data.error || "Gagal menambah kredit tenant.",
        });
        return;
      }
      await refreshTenants();
      setCustomAmounts((prev) => ({ ...prev, [tenant.id]: "" }));
      setCustomNotes((prev) => ({ ...prev, [tenant.id]: "" }));
      setFeedback({
        type: "ok",
        text: `Berhasil menambahkan +${amount.toLocaleString("id-ID")} kredit ke ${tenant.name}.`,
      });
    } finally {
      setBusyTenantId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Manajemen Tenant Agensi
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Kelola agensi outsourcing terdaftar, konfigurasi nomor WhatsApp, dan alokasi kuota kredit.
          </p>
        </div>
        <Link
          href="/admin/tenants/new"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" />
          Tambah Tenant Baru
        </Link>
      </div>

      {/* Search Bar */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama agensi, slug, email, phone_number_id, atau kota..."
            className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white pl-10 pr-4 py-2 text-sm text-slate-900"
          />
        </div>
        <span className="text-xs font-medium text-slate-500">
          Menampilkan {filtered.length} dari {tenants.length} agensi
        </span>
      </div>

      {feedback && (
        <div
          className={`flex items-start gap-2.5 rounded-2xl border p-4 text-sm ${
            feedback.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-rose-200 bg-rose-50 text-rose-900"
          }`}
        >
          {feedback.type === "ok" ? (
            <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="h-4.5 w-4.5 text-rose-600 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Tenant Cards */}
      <div className="space-y-4">
        {filtered.map((t) => {
          const isLow = t.creditBalance <= t.lowCreditThreshold;
          const isBusy = busyTenantId === t.id;
          return (
            <div
              key={t.id}
              className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-4"
            >
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-bold text-slate-900">{t.name}</h2>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-700">
                      {t.slug}
                    </span>
                    {isLow && (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                        Kuota Menipis
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-slate-600">
                    {t.email || "Email belum diatur"} · WA ID:{" "}
                    <span className="font-mono text-slate-800">
                      {t.waPhoneNumberId}
                    </span>{" "}
                    · No:{" "}
                    <span className="font-mono text-slate-800">
                      {t.waDisplayNumber}
                    </span>
                  </p>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    <span>{t.projectCount} proyek</span>
                    <span>·</span>
                    <span>{t.candidateCount} kandidat</span>
                    {t.headquartersLabel && (
                      <>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 text-emerald-800 font-medium">
                          <MapPin className="h-3.5 w-3.5" />
                          {t.headquartersLabel}
                        </span>
                      </>
                    )}
                    <span>·</span>
                    <span>Terdaftar {formatWibDateTimeShort(t.createdAt)} WIB</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3.5 py-1.5 text-sm font-bold text-emerald-900 tabular-nums">
                    <Coins className="h-4 w-4" />
                    {t.creditBalance.toLocaleString("id-ID")} Kredit
                  </span>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleTopup(t, 100)}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-emerald-200 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 disabled:opacity-50"
                  >
                    {isBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    +100
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleTopup(t, 500)}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 disabled:opacity-50"
                  >
                    +500
                  </button>
                </div>
              </div>

              {/* Custom Credit Adjustment Bar */}
              <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row gap-2.5">
                <input
                  type="number"
                  min={1}
                  placeholder="Jumlah kredit custom"
                  value={customAmounts[t.id] ?? ""}
                  onChange={(e) =>
                    setCustomAmounts((prev) => ({
                      ...prev,
                      [t.id]: e.target.value,
                    }))
                  }
                  className="sm:w-44 min-h-[40px] rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
                />
                <input
                  type="text"
                  placeholder="Catatan alokasi kredit (opsional)"
                  value={customNotes[t.id] ?? ""}
                  onChange={(e) =>
                    setCustomNotes((prev) => ({
                      ...prev,
                      [t.id]: e.target.value,
                    }))
                  }
                  className="flex-1 min-h-[40px] rounded-xl border border-slate-300 px-3 py-1.5 text-sm"
                />
                <button
                  type="button"
                  disabled={isBusy || !(Number(customAmounts[t.id]) > 0)}
                  onClick={() =>
                    handleTopup(
                      t,
                      Number(customAmounts[t.id]),
                      customNotes[t.id]
                    )
                  }
                  className="inline-flex min-h-[40px] items-center justify-center rounded-xl bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                >
                  Terapkan Top-Up
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
