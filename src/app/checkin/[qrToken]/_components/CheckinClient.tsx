"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, QrCode, UserCheck } from "lucide-react";

type CheckinClientProps = {
  qrToken: string;
  initialCheckedInAt: string | null;
  initialAttendanceStatus: string;
};

export function CheckinClient({
  qrToken,
  initialCheckedInAt,
  initialAttendanceStatus,
}: CheckinClientProps) {
  const [checkedInAt, setCheckedInAt] = useState(initialCheckedInAt);
  const [attendanceStatus, setAttendanceStatus] = useState(
    initialAttendanceStatus
  );
  const [officerName, setOfficerName] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCheckin() {
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch(`/api/checkin/${qrToken}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          officerName: officerName.trim() || undefined,
          notes: notes.trim() || undefined,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        checkedInAt?: string;
        attendanceStatus?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Gagal memproses QR Check-in.");
        return;
      }
      setCheckedInAt(data.checkedInAt ?? new Date().toISOString());
      setAttendanceStatus(data.attendanceStatus ?? "ATTENDED");
    } catch {
      setError("Koneksi ke server terputus.");
    } finally {
      setSubmitting(false);
    }
  }

  if (attendanceStatus === "ATTENDED" || checkedInAt) {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-center space-y-2">
        <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
        <p className="text-base font-bold text-emerald-950">
          Kandidat Sudah Check-In (ATTENDED)
        </p>
        {checkedInAt && (
          <p className="text-xs text-emerald-800">
            Tercatat pada{" "}
            {new Intl.DateTimeFormat("id-ID", {
              timeZone: "Asia/Jakarta",
              dateStyle: "medium",
              timeStyle: "short",
            }).format(new Date(checkedInAt))}{" "}
            WIB
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        <input
          type="text"
          value={officerName}
          onChange={(e) => setOfficerName(e.target.value)}
          placeholder="Nama Petugas Meja Check-In / HR (Opsional)"
          className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900"
        />
        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Catatan kedatangan, misal bawa KTP & SKCK asli (Opsional)"
          className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900"
        />
      </div>

      {error && (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {error}
        </p>
      )}

      <button
        type="button"
        disabled={submitting}
        onClick={handleCheckin}
        className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
      >
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Mencatat Kehadiran...
          </>
        ) : (
          <>
            <UserCheck className="h-4 w-4" />
            Konfirmasi Check-In Hadir Sekarang
          </>
        )}
      </button>

      <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
        <QrCode className="h-3.5 w-3.5 text-slate-400" />
        <span className="font-mono">{qrToken}</span>
      </div>
    </div>
  );
}
