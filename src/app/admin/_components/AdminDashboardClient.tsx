"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertCircle,
  Building2,
  Coins,
  LogOut,
  Plus,
} from "lucide-react";
import { formatWibDateTimeShort } from "@/lib/format";

export type AdminTenantItem = {
  id: string;
  name: string;
  slug: string;
  email: string | null;
  waPhoneNumberId: string;
  waDisplayNumber: string;
  creditBalance: number;
  projectCount: number;
  candidateCount: number;
};

export type AdminLedgerItem = {
  id: string;
  delta: number;
  balanceAfter: number;
  type: string;
  description: string;
  createdAt: string;
  tenantName: string;
  projectCode: string | null;
};

type AdminDashboardClientProps = {
  health: {
    database: string;
    dbLatencyMs: number;
    totalTenants: number;
    totalProjects: number;
    totalCandidates: number;
    totalCredits: number;
  };
  initialTenants: AdminTenantItem[];
  initialLedger: AdminLedgerItem[];
};

export function AdminDashboardClient({
  health,
  initialTenants,
  initialLedger,
}: AdminDashboardClientProps) {
  const router = useRouter();
  const [tenants, setTenants] = useState<AdminTenantItem[]>(initialTenants);
  const [ledger, setLedger] = useState<AdminLedgerItem[]>(initialLedger);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [waPhoneNumberId, setWaPhoneNumberId] = useState("");
  const [waDisplayNumber, setWaDisplayNumber] = useState("");
  const [initialCredits, setInitialCredits] = useState(100);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function refreshAdmin() {
    const res = await fetch("/api/admin/tenants");
    if (!res.ok) return;
    const data = (await res.json()) as {
      tenants: AdminTenantItem[];
      ledger: Array<{
        id: string;
        delta: number;
        balanceAfter: number;
        type: string;
        description: string;
        createdAt: string;
        tenant: { name: string };
        project: { code: string } | null;
      }>;
    };
    setTenants(data.tenants);
    setLedger(
      data.ledger.map((l) => ({
        id: l.id,
        delta: l.delta,
        balanceAfter: l.balanceAfter,
        type: l.type,
        description: l.description,
        createdAt: l.createdAt,
        tenantName: l.tenant.name,
        projectCode: l.project?.code ?? null,
      }))
    );
  }

  async function handleCreateTenant(e: React.FormEvent) {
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
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Gagal membuat tenant.");
        return;
      }
      setName("");
      setSlug("");
      setEmail("");
      setPassword("");
      setWaPhoneNumberId("");
      setWaDisplayNumber("");
      await refreshAdmin();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleQuickTopup(tenantId: string, amount: number) {
    await fetch("/api/admin/tenants", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "TOPUP_TENANT",
        tenantId,
        amount,
        description: `Alokasi Kredit Admin (+${amount})`,
      }),
    });
    await refreshAdmin();
  }

  async function handleLogout() {
    await fetch("/api/admin/logout", { method: "POST" });
    router.push("/admin/login");
    router.refresh();
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-800">
            <Activity className="h-3.5 w-3.5" />
            PostgreSQL {health.database} ({health.dbLatencyMs} ms)
          </span>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">
            SaaS Admin Console — KuotaKerja
          </h1>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-rose-50 hover:text-rose-700"
        >
          <LogOut className="h-4 w-4" />
          Keluar Admin
        </button>
      </div>

      {/* Platform Health Metrics */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Total Tenant Agensi", value: health.totalTenants },
          { label: "Total Proyek Aktif/Arsip", value: health.totalProjects },
          { label: "Total Kandidat Terproses", value: health.totalCandidates },
          { label: "Total Kredit Beredar", value: health.totalCredits },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs"
          >
            <p className="text-xs font-medium text-slate-500">{item.label}</p>
            <p className="mt-2 text-3xl font-bold text-slate-900">
              {item.value.toLocaleString("id-ID")}
            </p>
          </div>
        ))}
      </section>

      <section className="grid gap-6 lg:grid-cols-12">
        {/* Create Tenant */}
        <form
          onSubmit={handleCreateTenant}
          className="lg:col-span-5 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-3.5 h-fit"
        >
          <div className="flex items-center gap-2">
            <Building2 className="h-4.5 w-4.5 text-emerald-700" />
            <h2 className="text-base font-bold text-slate-900">
              Tambah Tenant Agensi Baru
            </h2>
          </div>

          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nama Agensi (PT ...)"
            className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="text"
              required
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="slug-agensi"
              className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono"
            />
            <input
              type="number"
              min={0}
              value={initialCredits}
              onChange={(e) => setInitialCredits(Number(e.target.value))}
              placeholder="Kredit Awal"
              className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="email@agensi.id"
            className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password login agensi"
            className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="text"
              required
              value={waPhoneNumberId}
              onChange={(e) => setWaPhoneNumberId(e.target.value)}
              placeholder="WA phone_number_id"
              className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono"
            />
            <input
              type="text"
              required
              value={waDisplayNumber}
              onChange={(e) => setWaDisplayNumber(e.target.value)}
              placeholder="6281234567890"
              className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            <Plus className="h-4 w-4" />
            Daftarkan Tenant
          </button>
        </form>

        {/* Tenant Directory */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-4">
          <h2 className="text-base font-bold text-slate-900">
            Daftar Tenant Terdaftar ({tenants.length})
          </h2>

          <div className="space-y-3">
            {tenants.map((t) => (
              <div
                key={t.id}
                className="rounded-xl border border-slate-200 bg-[#faf8f5] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
              >
                <div className="space-y-1">
                  <p className="text-sm font-bold text-slate-900">{t.name}</p>
                  <p className="text-xs text-slate-600">
                    {t.email} · <span className="font-mono">{t.waPhoneNumberId}</span>
                  </p>
                  <p className="text-xs text-slate-500">
                    {t.projectCount} proyek · {t.candidateCount} kandidat
                  </p>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-900">
                    <Coins className="h-3.5 w-3.5" />
                    {t.creditBalance}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleQuickTopup(t.id, 100)}
                    className="min-h-[36px] rounded-lg border border-emerald-200 bg-white px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                  >
                    +100 Kredit
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Global Credit Ledger */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-4">
        <h2 className="text-base font-bold text-slate-900">
          Global Credit Ledger (Semua Tenant)
        </h2>

        <div className="divide-y divide-slate-100">
          {ledger.map((row) => (
            <div
              key={row.id}
              className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
            >
              <div>
                <p className="font-semibold text-slate-900">
                  {row.tenantName}{" "}
                  {row.projectCode && (
                    <span className="font-mono text-slate-600">
                      ({row.projectCode})
                    </span>
                  )}
                </p>
                <p className="text-slate-600">{row.description}</p>
                <p className="text-slate-400">
                  {formatWibDateTimeShort(row.createdAt)} WIB
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                  {row.type}
                </span>
                <span
                  className={`text-sm font-bold ${
                    row.delta > 0 ? "text-emerald-700" : "text-slate-800"
                  }`}
                >
                  {row.delta > 0 ? `+${row.delta}` : row.delta}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
