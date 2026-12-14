"use client";

import { useState } from "react";
import Link from "next/link";
import type { SlotStatus } from "@prisma/client";
import {
  AlertCircle,
  ArrowLeft,
  BellRing,
  Calendar,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  Plus,
  Trash2,
  UserCheck,
} from "lucide-react";
import { formatWibDate, formatWibTime } from "@/lib/format";

export type SlotRowItem = {
  id: string;
  startTime: string;
  endTime: string;
  locationOrLink: string | null;
  interviewerName: string | null;
  status: SlotStatus;
  reminder24hSentAt: string | null;
  reminder3hSentAt: string | null;
  candidate: {
    id: string;
    fullName: string | null;
    waPhone: string;
  } | null;
};

type SlotsManagerClientProps = {
  projectId: string;
  initialSlots: SlotRowItem[];
  defaultStart: string;
  defaultEnd: string;
};

export function SlotsManagerClient({
  projectId,
  initialSlots,
  defaultStart,
  defaultEnd,
}: SlotsManagerClientProps) {
  const [slots, setSlots] = useState<SlotRowItem[]>(initialSlots);
  const [startTime, setStartTime] = useState(defaultStart);
  const [endTime, setEndTime] = useState(defaultEnd);
  const [locationOrLink, setLocationOrLink] = useState(
    initialSlots[0]?.locationOrLink ?? ""
  );
  const [interviewerName, setInterviewerName] = useState(
    initialSlots[0]?.interviewerName ?? ""
  );
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleAddSlot(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch(`/api/projects/${projectId}/slots`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slots: [
            {
              startTime,
              endTime,
              locationOrLink: locationOrLink || undefined,
              interviewerName: interviewerName || undefined,
            },
          ],
        }),
      });

      const data = (await res.json()) as {
        error?: string;
        slots?: SlotRowItem[];
      };

      if (!res.ok || !data.slots) {
        setError(data.error || "Gagal menambah slot wawancara.");
        return;
      }

      setSlots(data.slots);
    } catch {
      setError("Koneksi gagal saat menambah slot.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteSlot(slotId: string) {
    setDeletingId(slotId);
    setError(null);
    try {
      const res = await fetch(
        `/api/projects/${projectId}/slots?slotId=${encodeURIComponent(slotId)}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        setError(data.error || "Slot tidak dapat dihapus.");
        return;
      }
      setSlots((prev) => prev.filter((s) => s.id !== slotId));
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/projects"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Proyek
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Add Slot Form */}
        <form
          onSubmit={handleAddSlot}
          className="lg:col-span-5 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-4 h-fit"
        >
          <h2 className="text-base font-bold text-slate-900">
            Tambah Slot Jadwal Baru
          </h2>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Waktu Mulai (WIB) <span className="text-rose-600">*</span>
            </label>
            <input
              type="datetime-local"
              required
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Waktu Selesai (WIB) <span className="text-rose-600">*</span>
            </label>
            <input
              type="datetime-local"
              required
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Lokasi / Link Wawancara
            </label>
            <input
              type="text"
              value={locationOrLink}
              onChange={(e) => setLocationOrLink(e.target.value)}
              placeholder="Contoh: Kantor Cabang Bandung / Google Meet"
              className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nama Pewawancara
            </label>
            <input
              type="text"
              value={interviewerName}
              onChange={(e) => setInterviewerName(e.target.value)}
              placeholder="Contoh: Budi Santoso (HR Ops)"
              className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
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
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Menyimpan...
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" />
                Tambahkan Slot
              </>
            )}
          </button>
        </form>

        {/* Existing Slots List */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Daftar Slot Wawancara ({slots.length})
            </h2>
          </div>

          {slots.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
              Belum ada slot wawancara pada proyek ini.
            </div>
          ) : (
            <div className="space-y-3">
              {slots.map((slot) => {
                const isBooked = slot.status === "BOOKED" && slot.candidate;
                return (
                  <div
                    key={slot.id}
                    className={`rounded-xl border p-4 space-y-2 ${
                      isBooked
                        ? "border-emerald-200 bg-emerald-50/40"
                        : "border-slate-200 bg-[#faf8f5]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                          <Calendar className="h-4 w-4 text-teal-700" />
                          <span>{formatWibDate(slot.startTime)}</span>
                        </div>
                        <div className="flex items-center gap-2 text-sm font-medium text-emerald-800">
                          <Clock className="h-4 w-4" />
                          <span>
                            {formatWibTime(slot.startTime)} –{" "}
                            {formatWibTime(slot.endTime)} WIB
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                            isBooked
                              ? "border-emerald-200 bg-emerald-100 text-emerald-800"
                              : "border-slate-200 bg-white text-slate-700"
                          }`}
                        >
                          {isBooked ? "Terisi" : "Tersedia"}
                        </span>

                        {!isBooked && slot.status === "AVAILABLE" && (
                          <button
                            type="button"
                            disabled={deletingId === slot.id}
                            onClick={() => handleDeleteSlot(slot.id)}
                            aria-label="Hapus slot"
                            className="flex h-9 w-9 items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {slot.locationOrLink && (
                      <p className="flex items-center gap-1.5 text-xs text-slate-600">
                        <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        {slot.locationOrLink}
                      </p>
                    )}

                    {slot.interviewerName && (
                      <p className="flex items-center gap-1.5 text-xs text-slate-500">
                        <UserCheck className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        {slot.interviewerName}
                      </p>
                    )}

                    {isBooked && slot.candidate && (
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white border border-emerald-200/80 px-3 py-2 text-xs">
                        <div className="flex items-center gap-2 font-semibold text-slate-900">
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          <span>
                            {slot.candidate.fullName || slot.candidate.waPhone}{" "}
                            ({slot.candidate.waPhone})
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-slate-500">
                          {slot.reminder24hSentAt && (
                            <span className="inline-flex items-center gap-1 text-teal-700">
                              <BellRing className="h-3 w-3" /> H-24h terkirim
                            </span>
                          )}
                          {slot.reminder3hSentAt && (
                            <span className="inline-flex items-center gap-1 text-teal-700">
                              <BellRing className="h-3 w-3" /> H-3h terkirim
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
