import { Suspense } from "react";
import { headers } from "next/headers";
import { connection } from "next/server";
import { Loader2 } from "lucide-react";
import { buildClientShortlistUrl } from "@/lib/domains";
import { prisma } from "@/lib/prisma";
import { formatStandardLocationLabel } from "@/lib/regions";
import { requireDashboardTenant } from "@/lib/tenant";
import { buildWaMeLink } from "@/lib/whatsapp";
import {
  ProjectsListClient,
  type ProjectListItem,
} from "./_components/ProjectsListClient";

async function loadProjects() {
  const [tenant, hdrs] = await Promise.all([requireDashboardTenant(), headers()]);

  const projects = await prisma.project.findMany({
    where: { tenantId: tenant.id },
    orderBy: { createdAt: "desc" },
    include: {
      province: { select: { name: true } },
      regency: { select: { name: true } },
      placementLocations: { select: { label: true } },
      candidates: { select: { status: true } },
      interviewSlots: { select: { status: true } },
    },
  });

  const items: ProjectListItem[] = projects.map((p) => ({
    id: p.id,
    code: p.code,
    title: p.title,
    category: p.category,
    clientName: p.clientName,
    location:
      formatStandardLocationLabel({
        regencyName: p.regency?.name,
        provinceName: p.province?.name,
      }) || p.location,
    placementLocations: p.placementLocations.map((pl) => pl.label),
    description: p.description,
    status: p.status,
    requiredDocuments: p.requiredDocuments,
    shortlistToken: p.shortlistToken,
    shortlistUrl: buildClientShortlistUrl(p.shortlistToken, hdrs),
    waMeLink: buildWaMeLink(tenant.waDisplayNumber, p.code),
    totalCandidates: p.candidates.length,
    verifiedOrScheduledCount: p.candidates.filter((c) =>
      ["VERIFIED", "INTERVIEW_SCHEDULED", "WARM_POOL", "HIRED"].includes(
        c.status
      )
    ).length,
    availableSlotsCount: p.interviewSlots.filter((s) => s.status === "AVAILABLE")
      .length,
    bookedSlotsCount: p.interviewSlots.filter((s) => s.status === "BOOKED")
      .length,
  }));

  return { tenant, items };
}

async function ProjectsContent() {
  await connection();
  const data = await loadProjects();
  if (!data) return null;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
          Manajemen Kampanye
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Proyek Lowongan
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Kelola kode kampanye WhatsApp, tautan <code className="font-mono">wa.me</code>, slot interview, dan portal shortlist klien.
        </p>
      </div>

      <ProjectsListClient initialProjects={data.items} />
    </div>
  );
}

export default function ProjectsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center gap-2 text-sm text-slate-600 py-8">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
          <span>Memuat daftar proyek...</span>
        </div>
      }
    >
      <ProjectsContent />
    </Suspense>
  );
}
