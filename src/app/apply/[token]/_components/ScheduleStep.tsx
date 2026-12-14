"use client";

import { useState } from "react";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  UserCheck,
} from "lucide-react";
import type { ApplySlotItem } from "./types";

type ScheduleStepProps = {
  token: string;
  availableSlots: ApplySlotItem[];
  onBooked: (slot: ApplySlotItem) => void;
  onRefreshSlots: () => Promise<void>;
};

function formatSlotDate(iso: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(iso));
}

function formatSlotTime(iso: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
}

export function ScheduleStep({
  token,
  availableSlots,
  onBooked,
  onRefreshSlots,
}: ScheduleStepProps) {
  const [selectedSlotId, setSelectedSlotId] = useState<string>(
    availableSlots[0]?.id ?? ""
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConfirm() {
    if (!selectedSlotId) return;
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch(`/api/apply/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "BOOK_SLOT",
          slotId: selectedSlotId,
        }),
      });

      const data = (await res.json()) as {
        booked?: boolean;
        interviewSlot?: ApplySlotItem;
        error?: string;
      };

      if (res.status === 409) {
        setError(
          data.error ||
            "Slot baru saja dipilih kandidat lain. Memuat ulang jadwal tersedia..."
        );
        await onRefreshSlots();
        return;
      }

      if (!res.ok || !data.booked || !data.interviewSlot) {
        setError(data.error || "Gagal mengunci jadwal interview.");
        return;
      }

      onBooked(data.interviewSlot);
    } catch {
      setError("Gagal terhubung ke server. Silakan coba lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  if (availableSlots.length === 0) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-center space-y-2">
        <Clock className="mx-auto h-8 w-8 text-amber-600" />
        <h2 className="text-base font-semibold text-amber-950">
          Jadwal Interview Sedang Penuh
        </h2>
        <p className="text-sm text-amber-800">
          Semua dokumen Anda sudah terverifikasi. Saat ini kuota jadwal interview sedang penuh, tim rekrutmen kami akan menghubungi Anda melalui WhatsApp segera setelah slot baru dibuka.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <h2 className="text-base font-semibold text-slate-900">
          Pilih Jadwal Interview
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Pilih salah satu jadwal yang tersedia. Konfirmasi akan langsung dikirim ke WhatsApp Anda.
        </p>
      </div>

      <div className="space-y-2.5">
        {availableSlots.map((slot) => {
          const isSelected = selectedSlotId === slot.id;
          return (
            <button
              key={slot.id}
              type="button"
              onClick={() => setSelectedSlotId(slot.id)}
              className={`w-full rounded-xl border p-4 text-left transition-all ${
                isSelected
                  ? "border-blue-600 bg-blue-50/60 ring-2 ring-blue-100"
                  : "border-slate-200 bg-white hover:border-slate-300"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <Calendar className="h-4 w-4 text-blue-600 shrink-0" />
                    <span>{formatSlotDate(slot.startTime)}</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm font-medium text-blue-700">
                    <Clock className="h-4 w-4 shrink-0" />
                    <span>
                      {formatSlotTime(slot.startTime)} –{" "}
                      {formatSlotTime(slot.endTime)} WIB
                    </span>
                  </div>
                  {slot.locationOrLink && (
                    <div className="flex items-start gap-2 text-xs text-slate-600">
                      <MapPin className="h-3.5 w-3.5 shrink-0 mt-0.5 text-slate-400" />
                      <span>{slot.locationOrLink}</span>
                    </div>
                  )}
                  {slot.interviewerName && (
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <UserCheck className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span>Pewawancara: {slot.interviewerName}</span>
                    </div>
                  )}
                </div>

                <div
                  className={`mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                    isSelected
                      ? "border-blue-600 bg-blue-600 text-white"
                      : "border-slate-300 bg-white"
                  }`}
                >
                  {isSelected && <CheckCircle2 className="h-3.5 w-3.5" />}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      <button
        type="button"
        disabled={!selectedSlotId || submitting}
        onClick={handleConfirm}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 disabled:opacity-60"
      >
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Mengunci Jadwal Interview...
          </>
        ) : (
          "Konfirmasi Jadwal Interview"
        )}
      </button>
    </div>
  );
}
