"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Briefcase,
  Coins,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareCode,
  Settings,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";

type DashboardShellProps = {
  tenantName: string;
  creditBalance: number;
  mockWhatsAppEnabled: boolean;
  children: React.ReactNode;
};

type NavItem = {
  href: string;
  label: string;
  icon: "overview" | "projects" | "candidates" | "pool" | "billing" | "settings" | "sim";
  matchPrefix?: boolean;
};

const BASE_NAV: NavItem[] = [
  { href: "/", label: "Ringkasan", icon: "overview", matchPrefix: false },
  {
    href: "/projects",
    label: "Proyek Lowongan",
    icon: "projects",
    matchPrefix: true,
  },
  {
    href: "/candidates",
    label: "Pipeline Kandidat",
    icon: "candidates",
    matchPrefix: true,
  },
  {
    href: "/talent-pool",
    label: "Warm Talent Pool",
    icon: "pool",
    matchPrefix: true,
  },
  {
    href: "/billing",
    label: "Kredit & Billing",
    icon: "billing",
    matchPrefix: true,
  },
  {
    href: "/settings",
    label: "Pengaturan Agensi",
    icon: "settings",
    matchPrefix: true,
  },
];

function renderNavIcon(icon: NavItem["icon"], active: boolean) {
  const cls = `h-4.5 w-4.5 shrink-0 ${active ? "text-emerald-700" : "text-slate-500"}`;
  switch (icon) {
    case "overview":
      return <LayoutDashboard className={cls} />;
    case "projects":
      return <Briefcase className={cls} />;
    case "candidates":
      return <Users className={cls} />;
    case "pool":
      return <Sparkles className={cls} />;
    case "billing":
      return <Coins className={cls} />;
    case "settings":
      return <Settings className={cls} />;
    case "sim":
      return <MessageSquareCode className={cls} />;
  }
}

export function DashboardShell({
  tenantName,
  creditBalance,
  mockWhatsAppEnabled,
  children,
}: DashboardShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  const navItems: NavItem[] = mockWhatsAppEnabled
    ? [
        ...BASE_NAV,
        {
          href: "/dev/wa-simulator",
          label: "Simulator WA (Dev)",
          icon: "sim",
          matchPrefix: true,
        },
      ]
    : BASE_NAV;

  function isActive(item: NavItem) {
    if (!item.matchPrefix) {
      return pathname === item.href || pathname === "/overview";
    }
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white border-r border-slate-200/90">
      <div className="p-5 space-y-6">
        {/* Brand */}
        <div className="flex items-center justify-between gap-2">
          <Link href="/" onClick={() => setDrawerOpen(false)}>
            <BrandLogo size="md" subtitle="AI Recruitment Ops" />
          </Link>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Tutup menu"
            className="md:hidden flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav aria-label="Navigasi Agensi" className="space-y-1">
          {navItems.map((item) => {
            const active = isActive(item);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setDrawerOpen(false)}
                className={`flex min-h-[44px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-emerald-50 text-emerald-900 border border-emerald-200/70"
                    : "text-slate-700 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                {renderNavIcon(item.icon, active)}
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Agency + Credit Balance Footer */}
      <div className="p-4 border-t border-slate-100 space-y-3">
        <div className="rounded-xl bg-[#faf8f5] border border-slate-200/80 p-3.5 space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Agensi Aktif
          </p>
          <p className="text-sm font-semibold text-slate-900 truncate">
            {tenantName}
          </p>
          <div className="flex items-center justify-between pt-1">
            <span className="text-xs text-slate-600">Saldo Kredit</span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                creditBalance > 10
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-amber-100 text-amber-800"
              }`}
            >
              <Coins className="h-3 w-3" />
              {creditBalance.toLocaleString("id-ID")}
            </span>
          </div>
          <Link
            href="/billing/topup"
            onClick={() => setDrawerOpen(false)}
            className="mt-1 flex min-h-[38px] w-full items-center justify-center rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
          >
            Top-Up Kredit
          </Link>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 disabled:opacity-60"
        >
          <LogOut className="h-3.5 w-3.5" />
          {loggingOut ? "Keluar..." : "Keluar"}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#faf8f5] text-slate-900 flex flex-col md:flex-row">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden md:block md:w-64 md:shrink-0 md:sticky md:top-0 md:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Compact Header Bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/95 backdrop-blur px-4 py-3 md:hidden">
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label="Buka menu navigasi"
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="flex flex-col items-center">
          <BrandLogo size="sm" />
          <p className="text-xs text-slate-500 truncate max-w-[180px] mt-0.5">
            {tenantName}
          </p>
        </div>
        <Link
          href="/billing"
          className="inline-flex min-h-[40px] items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-bold text-emerald-800"
        >
          <Coins className="h-3.5 w-3.5" />
          {creditBalance}
        </Link>
      </header>

      {/* Mobile Slide-Out Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-slate-900/35 backdrop-blur-[1px]"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-[85vw] h-full shadow-xl">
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
