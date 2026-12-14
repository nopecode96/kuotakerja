"use client";

import { useState } from "react";
import type { DocumentType } from "@prisma/client";
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  FileCheck2,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { DOCUMENT_META } from "@/lib/screening";
import type { ApplyDocumentItem } from "./types";

type DocumentStepProps = {
  token: string;
  requiredDocuments: DocumentType[];
  documents: ApplyDocumentItem[];
  onDocumentUpdated: (doc: ApplyDocumentItem, allVerified: boolean) => void;
  onContinueToSchedule: () => void;
};

export function DocumentStep({
  token,
  requiredDocuments,
  documents,
  onDocumentUpdated,
  onContinueToSchedule,
}: DocumentStepProps) {
  const [uploadingType, setUploadingType] = useState<DocumentType | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const docByType = new Map(documents.map((d) => [d.type, d]));
  const verifiedCount = requiredDocuments.filter(
    (t) => docByType.get(t)?.verificationStatus === "VERIFIED"
  ).length;
  const allVerified =
    requiredDocuments.length > 0 && verifiedCount === requiredDocuments.length;

  async function handleFileSelect(docType: DocumentType, file: File | null) {
    if (!file) return;
    setUploadError(null);
    setUploadingType(docType);

    try {
      const formData = new FormData();
      formData.append("docType", docType);
      formData.append("file", file);

      const res = await fetch(`/api/apply/${token}/documents`, {
        method: "POST",
        body: formData,
      });

      const data = (await res.json()) as {
        document?: ApplyDocumentItem;
        allDocumentsVerified?: boolean;
        error?: string;
      };

      if (!res.ok || !data.document) {
        setUploadError(
          data.error || "Gagal mengunggah atau memverifikasi dokumen."
        );
        return;
      }

      onDocumentUpdated(data.document, Boolean(data.allDocumentsVerified));
    } catch {
      setUploadError("Koneksi terputus saat mengunggah dokumen.");
    } finally {
      setUploadingType(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Unggah Dokumen Wajib
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Dokumen diverifikasi otomatis oleh AI Vision. Pastikan foto terang dan tidak buram.
            </p>
          </div>
          <span className="shrink-0 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
            {verifiedCount}/{requiredDocuments.length} Valid
          </span>
        </div>
      </div>

      {uploadError && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
          <span>{uploadError}</span>
        </div>
      )}

      <div className="space-y-3">
        {requiredDocuments.map((docType) => {
          const meta = DOCUMENT_META[docType];
          const existing = docByType.get(docType);
          const isUploading = uploadingType === docType;
          const isVerified = existing?.verificationStatus === "VERIFIED";
          const isRejected = existing?.verificationStatus === "REJECTED";

          return (
            <div
              key={docType}
              className={`rounded-xl border bg-white p-4 shadow-xs transition-colors ${
                isVerified
                  ? "border-emerald-200 bg-emerald-50/30"
                  : isRejected
                    ? "border-rose-200"
                    : "border-slate-200"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    {meta.label}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {meta.description}
                  </p>
                </div>

                {isUploading ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-blue-100 px-2.5 py-1 text-xs font-semibold text-blue-700">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Cek AI...
                  </span>
                ) : isVerified ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Terverifikasi
                  </span>
                ) : isRejected ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-rose-100 px-2.5 py-1 text-xs font-semibold text-rose-700">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Perlu Ulang
                  </span>
                ) : (
                  <span className="inline-flex shrink-0 items-center rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                    Wajib
                  </span>
                )}
              </div>

              {isVerified && existing?.extractedData && (
                <div className="mt-3 rounded-lg bg-emerald-50 border border-emerald-100 px-3 py-2 text-xs text-emerald-900 space-y-0.5">
                  {existing.extractedData.fullName && (
                    <p>
                      <span className="font-medium">Nama:</span>{" "}
                      {existing.extractedData.fullName}
                    </p>
                  )}
                  {existing.extractedData.idNumber && (
                    <p>
                      <span className="font-medium">Nomor:</span>{" "}
                      {existing.extractedData.idNumber}
                    </p>
                  )}
                  {existing.expiryDate && (
                    <p>
                      <span className="font-medium">Berlaku s/d:</span>{" "}
                      {new Date(existing.expiryDate).toLocaleDateString("id-ID")}
                    </p>
                  )}
                </div>
              )}

              {isRejected && existing?.aiFailureReason && (
                <div className="mt-3 rounded-lg bg-rose-50 border border-rose-100 px-3 py-2 text-xs text-rose-800">
                  {existing.aiFailureReason}
                </div>
              )}

              <div className="mt-3">
                <label
                  className={`flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-xs font-semibold transition-colors ${
                    isUploading || uploadingType !== null
                      ? "pointer-events-none opacity-50 border-slate-200 bg-slate-50 text-slate-500"
                      : isVerified
                        ? "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        : isRejected
                          ? "border-rose-300 bg-rose-600 text-white hover:bg-rose-700"
                          : "border-blue-600 bg-blue-50 text-blue-700 hover:bg-blue-100"
                  }`}
                >
                  {isUploading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Memverifikasi dengan Gemini AI...
                    </>
                  ) : isVerified ? (
                    <>
                      <FileCheck2 className="h-4 w-4" />
                      Ganti Foto {docType}
                    </>
                  ) : isRejected ? (
                    <>
                      <RefreshCw className="h-4 w-4" />
                      Unggah Ulang {docType}
                    </>
                  ) : (
                    <>
                      <Camera className="h-4 w-4" />
                      Ambil / Pilih Foto {docType}
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={uploadingType !== null}
                    onChange={(e) => {
                      const f = e.target.files?.[0] ?? null;
                      e.target.value = "";
                      void handleFileSelect(docType, f);
                    }}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>
          );
        })}
      </div>

      {allVerified && (
        <button
          type="button"
          onClick={onContinueToSchedule}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700"
        >
          Semua Dokumen Valid — Pilih Jadwal Interview
          <ArrowRight className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
