import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Loader2 } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireDashboardTenant } from "@/lib/tenant";
import {
  SlotsManagerClient,
  type SlotRowItem,
} from "./_components/SlotsManagerClient";

function getTomorrowWibDefaults() {
  const now = new Date();
  const wibOffsetMs = 7 * 60 * 60 * 1000;
  const wibNow = new Date(now.getTime() + wibOffsetMs);
  const tomorrow = new Date(
    Date.UTC(
      wibNow.getUTCFullYear(),
      wibNow.getUTCMonth(),
      wibNow.getUTCDate() + 1
    )
  );
  const yyyy = tomorrow.getUTCFullYear();
  const mm = String(tomorrow.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(tomorrow.getUTCDate()).padStart(2, "0");
  return {
    start: `${yyyy}-${mm}-${dd}T09:00`,
    end: `${yyyy}-${mm}-${dd}T10:00`,
  };
}

async function loadProjectSlots(id: string, tenantId: string) {
  const project = await prisma.project.findFirst({
    where: { id, tenantId },
    include: {
      interviewSlots: {
        orderBy: { startTime: "asc" },
        include: {
          candidate: {
            select: { id: true, fullName: true, waPhone: true },
          },
        },
      },
    },
  });
  return { project, defaults: getTomorrowWibDefaults() };
}

async function ProjectSlotsContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const tenant = await requireDashboardTenant();
  const { id } = await params;
  const { project, defaults } = await loadProjectSlots(id, tenant.id);

  if (!project) {
    notFound();
  }

  const slotRows: SlotRowItem[] = project.interviewSlots.map((s) => ({
    id: s.id,
    startTime: s.startTime.toISOString(),
    endTime: s.endTime.toISOString(),
    locationOrLink: s.locationOrLink,
    interviewerName: s.interviewerName,
    status: s.status,
    reminder24hSentAt: s.reminder24hSentAt?.toISOString() ?? null,
    reminder3hSentAt: s.reminder3hSentAt?.toISOString() ?? null,
    candidate: s.candidate,
  }));

  return (
    <div className="space-y-6">
      <div>
        <span className="inline-block rounded-md bg-white border border-slate-200 px-2.5 py-0.5 font-mono text-xs font-bold text-slate-800">
          {project.code}
        </span>
        <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
          Slot Wawancara — {project.title}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Atur jadwal interview yang dapat dipilih otomatis oleh pelamar yang lolos AI Vision.
        </p>
      </div>

      <SlotsManagerClient
        projectId={project.id}
        initialSlots={slotRows}
        defaultStart={defaults.start}
        defaultEnd={defaults.end}
      />
    </div>
  );
}

export default function ProjectSlotsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex items-center gap-2 text-sm text-slate-600 py-8">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
          <span>Memuat slot wawancara...</span>
        </div>
      }
    >
      <ProjectSlotsContent params={params} />
    </Suspense>
  );
}
