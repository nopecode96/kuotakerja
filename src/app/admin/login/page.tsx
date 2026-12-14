import { Suspense } from "react";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Loader2 } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import {
  classifySubdomain,
  extractRequestHost,
  getPortalUrls,
} from "@/lib/domains";
import { AdminLoginForm } from "./_components/AdminLoginForm";

async function AdminLoginContent() {
  await connection();
  const hdrs = await headers();
  const { hostname } = extractRequestHost(hdrs);
  const role = classifySubdomain(hostname);
  const target = role === "admin" ? "/" : "/admin";

  if (await isAdminAuthenticated()) {
    redirect(target);
  }
  const urls = getPortalUrls(hdrs);

  return (
    <main className="min-h-screen bg-[#faf8f5] flex items-center justify-center p-4">
      <div className="max-w-md w-full rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-sm space-y-6">
        <div className="flex items-center justify-between">
          <BrandLogo size="md" subtitle="SaaS Admin Console" />
          <Link
            href={urls.apex}
            className="text-xs font-semibold text-slate-500 hover:text-slate-900"
          >
            Ke Beranda
          </Link>
        </div>

        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Autentikasi Platform Admin
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Kelola tenant agensi, mutasi kredit global, dan kesehatan infrastruktur PostgreSQL.
          </p>
        </div>

        <AdminLoginForm redirectTo={target} />
      </div>
    </main>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#faf8f5] flex items-center justify-center p-6">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
        </main>
      }
    >
      <AdminLoginContent />
    </Suspense>
  );
}
