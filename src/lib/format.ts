import type { CandidateStatus, ProjectStatus } from "@prisma/client";

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatWibDate(value: string | Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

export function formatWibTime(value: string | Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(value));
}

export function formatWibDateTimeShort(value: string | Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(value));
}

export const CANDIDATE_STATUS_META: Record<
  CandidateStatus,
  { label: string; badgeClass: string }
> = {
  PENDING_SCREENING: {
    label: "Menunggu Screening",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
  },
  KNOCKOUT_FAILED: {
    label: "Tidak Lolos Syarat",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
  },
  PENDING_DOCUMENTS: {
    label: "Unggah Dokumen",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  DOCUMENTS_FAILED: {
    label: "Dokumen Perlu Ulang",
    badgeClass: "bg-orange-50 text-orange-800 border-orange-200",
  },
  VERIFIED: {
    label: "Dokumen Valid (AI)",
    badgeClass: "bg-teal-50 text-teal-800 border-teal-200",
  },
  INTERVIEW_SCHEDULED: {
    label: "Jadwal Terkunci",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  SHORTLISTED: {
    label: "Shortlist Klien",
    badgeClass: "bg-indigo-50 text-indigo-800 border-indigo-200",
  },
  WAITLIST: {
    label: "Daftar Tunggu",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  WARM_POOL: {
    label: "Warm Talent Pool",
    badgeClass: "bg-sky-50 text-sky-800 border-sky-200",
  },
  HIRED: {
    label: "Diterima Kerja",
    badgeClass: "bg-emerald-600 text-white border-emerald-700",
  },
  REJECTED: {
    label: "Ditolak",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
  },
};

export const PROJECT_STATUS_META: Record<
  ProjectStatus,
  { label: string; badgeClass: string }
> = {
  DRAFT: {
    label: "Draf",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
  },
  ACTIVE: {
    label: "Aktif",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  PAUSED: {
    label: "Dijeda",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  CLOSED: {
    label: "Ditutup",
    badgeClass: "bg-slate-200 text-slate-700 border-slate-300",
  },
};
