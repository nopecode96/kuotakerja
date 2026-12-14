"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Briefcase,
  Building2,
  Coins,
  Database,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  PlusCircle,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";

type AdminShellProps = {
  totalTenants: number;
  totalCredits: number;
  dbLatencyMs: number;
  apexUrl: string;
  tenantUrl: string;
  children: React.ReactNode;
};

type AdminNavIcon =
  | "overview"
  | "tenants"
  | "new-tenant"
  | "projects"
  | "candidates"
  | "whatsapp"
  | "ledger"
  | "compliance"
  | "system";

type AdminNavItem = {
  href: string;
  label: string;
  icon: AdminNavIcon;
  exact?: boolean;
};

const NAV_GROUPS: Array<{ title: string; items: AdminNavItem[] }> = [
  {
    title: "Ringkasan & Agensi",
    items: [
      {
        href: "/admin",
        label: "Ringkasan Platform",
        icon: "overview",
        exact: true,
      },
      {
        href: "/admin/tenants",
        label: "Manajemen Tenant",
        icon: "tenants",
        exact: true,
      },
      {
        href: "/admin/tenants/new",
        label: "Tambah Tenant Baru",
        icon: "new-tenant",
      },
    ],
  },
  {
    title: "Operasional Rekrutmen",
    items: [
      {
        href: "/admin/projects",
        label: "Proyek & Lowongan",
        icon: "projects",
      },
      {
        href: "/admin/candidates",
        label: "Global Talent Pool",
        icon: "candidates",
      },
      {
        href: "/admin/whatsapp",
        label: "Antrean & Log WA",
        icon: "whatsapp",
      },
    ],
  },
  {
    title: "Keuangan & Tata Kelola",
    items: [
      {
        href: "/admin/ledger",
        label: "Kredit, Order & Ledger",
        icon: "ledger",
      },
      {
        href: "/admin/compliance",
        label: "Garansi & UU PDP",
        icon: "compliance",
      },
      {
        href: "/admin/system",
        label: "Kesehatan & Wilayah",
        icon: "system",
      },
    ],
  },
];

function renderNavIcon(icon: AdminNavIcon, active: boolean) {
  const cls = `h-4.5 w-4.5 shrink-0 ${
    active ? "text-emerald-700" : "text-slate-500"
  }`;
  switch (icon) {
    case "overview":
      return <LayoutDashboard className={cls} />;
    case "tenants":
      return <Building2 className={cls} />;
    case "new-tenant":
      return <PlusCircle className={cls} />;
    case "projects":
      return <Briefcase className={cls} />;
    case "candidates":
      return <Users className={cls} />;
    case "whatsapp":
      return <MessageSquare className={cls} />;
    case "ledger":
      return <Coins className={cls} />;
    case "compliance":
      return <ShieldCheck className={cls} />;
    case "system":
      return <Database className={cls} />;
  }
}

export function AdminShell({
  totalTenants,
  totalCredits,
  dbLatencyMs,
  apexUrl,
  tenantUrl,
  children,
}: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/admin/logout", { method: "POST" });
      router.push("/admin/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  function isActive(item: AdminNavItem) {
    if (item.exact && item.href === "/admin") {
      return pathname === "/" || pathname === "/admin";
    }
    if (item.exact) {
      return pathname === item.href;
    }
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white border-r border-slate-200/90 overflow-y-auto">
      <div className="p-5 space-y-6">
        {/* Brand */}
        <div className="flex items-center justify-between gap-2">
          <Link href="/admin" onClick={() => setDrawerOpen(false)}>
            <BrandLogo size="md" subtitle="SaaS Admin Console" />
          </Link>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Tutup menu admin"
            className="md:hidden flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Grouped Navigation */}
        <nav aria-label="Navigasi SaaS Admin" className="space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.title} className="space-y-1.5">
              <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {group.title}
              </p>
              <div className="space-y-1">
                {group.items.map((item) => {
                  const active = isActive(item);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setDrawerOpen(false)}
                      className={`flex min-h-[44px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                        active
                          ? "bg-emerald-50 text-emerald-900 border border-emerald-200/80 font-semibold"
                          : "text-slate-700 hover:bg-slate-50 hover:text-slate-900"
                      }`}
                    >
                      {renderNavIcon(item.icon, active)}
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      {/* Platform Summary + Portal Links + Logout */}
      <div className="p-4 border-t border-slate-100 space-y-3">
        <div className="rounded-xl bg-[#faf8f5] border border-slate-200/80 p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
              <Activity className="h-3.5 w-3.5 text-emerald-600" />
              PostgreSQL Healthy
            </span>
            <span className="font-mono text-[11px] font-semibold text-slate-500">
              {dbLatencyMs} ms
            </span>
          </div>
          <div className="flex items-center justify-between text-xs text-slate-600 pt-1">
            <span>Agensi Aktif</span>
            <span className="font-bold text-slate-900 tabular-nums">
              {totalTenants.toLocaleString("id-ID")}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span>Total Kredit Beredar</span>
            <span className="font-bold text-emerald-800 tabular-nums">
              {totalCredits.toLocaleString("id-ID")}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <a
            href={apexUrl}
            className="flex min-h-[38px] items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Beranda
            <ExternalLink className="h-3 w-3" />
          </a>
          <a
            href={tenantUrl}
            className="flex min-h-[38px] items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Tenant
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 disabled:opacity-60"
        >
          <LogOut className="h-3.5 w-3.5" />
          {loggingOut ? "Keluar..." : "Keluar Admin"}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#faf8f5] text-slate-900 flex flex-col md:flex-row">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden md:block md:w-72 md:shrink-0 md:sticky md:top-0 md:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Compact Header Bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/95 backdrop-blur px-4 py-3 md:hidden">
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label="Buka menu navigasi admin"
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="flex flex-col items-center">
          <BrandLogo size="sm" />
          <p className="text-[11px] font-semibold text-emerald-700 mt-0.5">
            SaaS Admin Console
          </p>
        </div>
        <Link
          href="/admin/ledger"
          className="inline-flex min-h-[40px] items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-bold text-emerald-800 tabular-nums"
        >
          <Coins className="h-3.5 w-3.5" />
          {totalCredits.toLocaleString("id-ID")}
        </Link>
      </header>

      {/* Mobile Slide-Out Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-slate-900/35 backdrop-blur-[1px]"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative z-10 w-76 max-w-[85vw] h-full shadow-xl">
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 min-w-0">
        <div className="mx-auto w-full max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
          {children}
        </div>
      </main>
    </div>
  );
}
