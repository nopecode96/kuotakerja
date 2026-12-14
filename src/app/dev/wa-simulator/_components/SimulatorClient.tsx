"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Coins,
  Loader2,
  MessageSquare,
  RefreshCw,
  Send,
} from "lucide-react";

export type SimTenant = {
  id: string;
  name: string;
  slug: string;
  waPhoneNumberId: string;
  waDisplayNumber: string;
  creditBalance: number;
};

export type SimProject = {
  id: string;
  tenantId: string;
  code: string;
  title: string;
  location: string | null;
};

export type SimMessage = {
  id: string;
  direction: "INBOUND" | "OUTBOUND";
  waPhone: string;
  waMessageId: string | null;
  body: string;
  createdAt: string;
  tenant: { name: string };
  candidate: {
    id: string;
    magicLinkToken: string;
    status: string;
    project: { code: string };
  } | null;
};

export type SimCandidate = {
  id: string;
  waPhone: string;
  waProfileName: string | null;
  fullName: string | null;
  status: string;
  magicLinkToken: string;
  createdAt: string;
  project: { code: string; title: string };
};

type SimulatorClientProps = {
  initialTenants: SimTenant[];
  initialProjects: SimProject[];
  initialMessages: SimMessage[];
  initialCandidates: SimCandidate[];
};

export function SimulatorClient({
  initialTenants,
  initialProjects,
  initialMessages,
  initialCandidates,
}: SimulatorClientProps) {
  const [tenants, setTenants] = useState<SimTenant[]>(initialTenants);
  const [projects, setProjects] = useState<SimProject[]>(initialProjects);
  const [messages, setMessages] = useState<SimMessage[]>(initialMessages);
  const [candidates, setCandidates] =
    useState<SimCandidate[]>(initialCandidates);

  const [tenantId, setTenantId] = useState(initialTenants[0]?.id ?? "");
  const tenantProjects = projects.filter((p) => p.tenantId === tenantId);
  const [projectCode, setProjectCode] = useState(
    tenantProjects[0]?.code ?? ""
  );
  const [waPhone, setWaPhone] = useState("081234567891");
  const [waProfileName, setWaProfileName] = useState("Ahmad Fauzi");
  const [messageBody, setMessageBody] = useState(
    tenantProjects[0]
      ? `Halo, saya ingin melamar untuk lowongan ${tenantProjects[0].code}`
      : ""
  );

  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<{
    magicLinkToken?: string;
    magicLinkUrl?: string;
    creditDeducted?: boolean;
    creditBalanceAfter?: number;
    creditExhausted?: boolean;
    matchedProject?: boolean;
  } | null>(null);

  const selectedTenant = tenants.find((t) => t.id === tenantId);

  function handleTenantChange(nextTenantId: string) {
    setTenantId(nextTenantId);
    const nextProjects = projects.filter((p) => p.tenantId === nextTenantId);
    const firstCode = nextProjects[0]?.code ?? "";
    setProjectCode(firstCode);
    setMessageBody(
      firstCode ? `Halo, saya ingin melamar untuk lowongan ${firstCode}` : ""
    );
  }

  function handleProjectChange(nextCode: string) {
    setProjectCode(nextCode);
    setMessageBody(`Halo, saya ingin melamar untuk lowongan ${nextCode}`);
  }

  async function refreshState() {
    setRefreshing(true);
    try {
      const res = await fetch("/api/dev/simulate-whatsapp");
      if (!res.ok) return;
      const data = (await res.json()) as {
        tenants: SimTenant[];
        projects: SimProject[];
        messages: SimMessage[];
        candidates: SimCandidate[];
      };
      setTenants(data.tenants);
      setProjects(data.projects);
      setMessages(data.messages);
      setCandidates(data.candidates);
    } finally {
      setRefreshing(false);
    }
  }

  async function handleSimulate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLastResult(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/dev/simulate-whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId,
          projectCode,
          waPhone,
          waProfileName,
          messageBody,
        }),
      });

      const data = (await res.json()) as {
        error?: string;
        result?: {
          magicLinkToken?: string;
          magicLinkUrl?: string;
          creditDeducted?: boolean;
          creditBalanceAfter?: number;
          creditExhausted?: boolean;
          matchedProject?: boolean;
        };
      };

      if (!res.ok) {
        setError(data.error || "Simulasi gagal dijalankan.");
        return;
      }

      setLastResult(data.result ?? null);
      await refreshState();
    } catch {
      setError("Gagal menghubungi server simulator.");
    } finally {
      setSubmitting(false);
    }
  }

  if (tenants.length === 0) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
        Belum ada Tenant di PostgreSQL. Jalankan{" "}
        <code className="font-mono bg-amber-100 px-1.5 py-0.5 rounded">
          npx prisma db seed
        </code>{" "}
        terlebih dahulu untuk mengisi data awal.
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left: Inbound Message Form */}
      <div className="lg:col-span-5 space-y-4">
        <form
          onSubmit={handleSimulate}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Kirim Pesan WhatsApp Masuk
            </h2>
            {selectedTenant && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-800">
                <Coins className="h-3.5 w-3.5" />
                {selectedTenant.creditBalance} Kredit
              </span>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Tenant (Agensi)
            </label>
            <select
              value={tenantId}
              onChange={(e) => handleTenantChange(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              {tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.waPhoneNumberId})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Proyek Aktif
            </label>
            <select
              value={projectCode}
              onChange={(e) => handleProjectChange(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              {tenantProjects.length === 0 ? (
                <option value="">Tidak ada proyek aktif</option>
              ) : (
                tenantProjects.map((p) => (
                  <option key={p.id} value={p.code}>
                    {p.code} — {p.title}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                No. WA Pelamar
              </label>
              <input
                type="text"
                required
                value={waPhone}
                onChange={(e) => setWaPhone(e.target.value)}
                placeholder="081234567891"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nama Profil WA
              </label>
              <input
                type="text"
                value={waProfileName}
                onChange={(e) => setWaProfileName(e.target.value)}
                placeholder="Ahmad Fauzi"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Isi Pesan Masuk
            </label>
            <textarea
              rows={3}
              value={messageBody}
              onChange={(e) => setMessageBody(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !projectCode}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Memproses Webhook...
              </>
            ) : (
              <>
                <Send className="h-4 w-4" />
                Simulasikan Pesan WhatsApp
              </>
            )}
          </button>
        </form>

        {lastResult && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 space-y-2.5 text-sm">
            <div className="font-semibold text-emerald-950">
              {lastResult.creditExhausted
                ? "Kredit Habis — Tidak Membuat Kandidat"
                : lastResult.creditDeducted
                  ? "Berhasil! 1 Kredit Dipotong & Magic Link Dikirim"
                  : "Kandidat Sudah Terdaftar (0 Kredit Dipotong Ulang)"}
            </div>
            {typeof lastResult.creditBalanceAfter === "number" && (
              <p className="text-xs text-emerald-800">
                Sisa saldo kredit tenant: <strong>{lastResult.creditBalanceAfter}</strong>
              </p>
            )}
            {lastResult.magicLinkToken && (
              <Link
                href={`/apply/${lastResult.magicLinkToken}`}
                target="_blank"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                Buka Magic Link (/apply/{lastResult.magicLinkToken.slice(0, 10)}…)
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        )}

        {/* Recent Candidates */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">
            Kandidat Terbaru (PostgreSQL)
          </h3>
          {candidates.length === 0 ? (
            <p className="text-xs text-slate-500">Belum ada kandidat.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {candidates.map((c) => (
                <li
                  key={c.id}
                  className="py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-800">
                      {c.fullName || c.waProfileName || c.waPhone}
                    </p>
                    <p className="text-slate-500">
                      {c.project.code} · {c.waPhone} ·{" "}
                      <span className="font-mono text-slate-700">{c.status}</span>
                    </p>
                  </div>
                  <Link
                    href={`/apply/${c.magicLinkToken}`}
                    target="_blank"
                    className="shrink-0 inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 font-medium text-blue-700 hover:bg-blue-50"
                  >
                    Buka
                    <ArrowUpRight className="h-3 w-3" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Right: Persisted WhatsAppMessage Logs */}
      <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-blue-600" />
            <h2 className="text-base font-semibold text-slate-900">
              Log WhatsAppMessage (Database)
            </h2>
          </div>
          <button
            type="button"
            onClick={refreshState}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
            />
            Muat Ulang
          </button>
        </div>

        {messages.length === 0 ? (
          <p className="text-sm text-slate-500 py-8 text-center">
            Belum ada pesan WhatsApp tersimpan di database.
          </p>
        ) : (
          <div className="space-y-3 max-h-[640px] overflow-y-auto pr-1">
            {messages.map((msg) => {
              const isOutbound = msg.direction === "OUTBOUND";
              return (
                <div
                  key={msg.id}
                  className={`rounded-xl border p-3.5 text-xs space-y-1.5 ${
                    isOutbound
                      ? "border-emerald-200 bg-emerald-50/60"
                      : "border-slate-200 bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-slate-500">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                          isOutbound
                            ? "bg-emerald-200 text-emerald-900"
                            : "bg-blue-100 text-blue-800"
                        }`}
                      >
                        {msg.direction}
                      </span>
                      <span className="font-medium text-slate-700">
                        {msg.waPhone}
                      </span>
                      {msg.candidate?.project?.code && (
                        <span className="font-mono text-slate-600">
                          {msg.candidate.project.code}
                        </span>
                      )}
                    </div>
                    <span>
                      {new Date(msg.createdAt).toLocaleTimeString("id-ID")}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap text-slate-800 leading-relaxed">
                    {msg.body}
                  </p>
                  {isOutbound && msg.candidate?.magicLinkToken && (
                    <div className="pt-1">
                      <Link
                        href={`/apply/${msg.candidate.magicLinkToken}`}
                        target="_blank"
                        className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline"
                      >
                        Buka tautan pelamar (/apply/{msg.candidate.magicLinkToken})
                        <ArrowUpRight className="h-3 w-3" />
                      </Link>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
