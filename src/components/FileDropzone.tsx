"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  FileImage,
  Loader2,
  RefreshCw,
  UploadCloud,
} from "lucide-react";

const DEFAULT_ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
];

const DEFAULT_MAX_SIZE_BYTES = 8 * 1024 * 1024; // 8 MB

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export type FileDropzoneProps = {
  actionLabel: string;
  helperText?: string;
  accept?: string;
  allowedMimeTypes?: string[];
  maxSizeBytes?: number;
  disabled?: boolean;
  isUploading?: boolean;
  status?: "idle" | "verified" | "rejected";
  errorMessage?: string | null;
  onFileAccepted: (file: File) => void | Promise<void>;
};

/**
 * Reusable accessible drag-and-drop file dropzone with click-to-browse fallback,
 * image thumbnail preview, file size/type validation, and status states.
 */
export function FileDropzone({
  actionLabel,
  helperText = "Tarik & lepas foto di sini, atau klik untuk memilih file (JPG, PNG, WEBP · maks 8 MB)",
  accept = "image/jpeg,image/png,image/webp",
  allowedMimeTypes = DEFAULT_ALLOWED_MIME_TYPES,
  maxSizeBytes = DEFAULT_MAX_SIZE_BYTES,
  disabled = false,
  isUploading = false,
  status = "idle",
  errorMessage = null,
  onFileAccepted,
}: FileDropzoneProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);

  const [isDragging, setIsDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    size: number;
    type: string;
    previewUrl: string | null;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (selectedFile?.previewUrl) {
        URL.revokeObjectURL(selectedFile.previewUrl);
      }
    };
  }, [selectedFile]);

  const isDisabled = disabled || isUploading;
  const displayedError = localError || errorMessage;

  function processFile(file: File | null) {
    if (!file || isDisabled) return;
    setLocalError(null);

    const mime = file.type.toLowerCase();
    const allowedSet = new Set(allowedMimeTypes.map((t) => t.toLowerCase()));
    if (!allowedSet.has(mime)) {
      setLocalError(
        "Format file tidak didukung. Gunakan foto JPG, PNG, atau WEBP."
      );
      return;
    }

    if (file.size <= 0 || file.size > maxSizeBytes) {
      setLocalError(
        `Ukuran file harus antara 1 byte hingga maksimal ${formatBytes(maxSizeBytes)}.`
      );
      return;
    }

    const previewUrl = mime.startsWith("image/")
      ? URL.createObjectURL(file)
      : null;

    setSelectedFile({
      name: file.name,
      size: file.size,
      type: file.type,
      previewUrl,
    });

    void onFileAccepted(file);
  }

  function handleDragEnter(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    if (isDisabled) return;
    dragDepthRef.current += 1;
    setIsDragging(true);
  }

  function handleDragOver(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    if (isDisabled) return;
    e.dataTransfer.dropEffect = "copy";
  }

  function handleDragLeave(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragging(false);
    }
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragging(false);
    if (isDisabled) return;
    const droppedFile = e.dataTransfer.files?.[0] ?? null;
    processFile(droppedFile);
  }

  function triggerFileDialog() {
    if (isDisabled) return;
    inputRef.current?.click();
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (isDisabled) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      triggerFileDialog();
    }
  }

  const containerStyle = isDisabled
    ? "cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400 opacity-70"
    : isDragging
      ? "cursor-copy border-emerald-600 bg-emerald-50/80 ring-2 ring-emerald-200"
      : displayedError || status === "rejected"
        ? "cursor-pointer border-rose-300 bg-rose-50/40 hover:border-rose-400 hover:bg-rose-50/70"
        : status === "verified"
          ? "cursor-pointer border-emerald-300 bg-white hover:border-emerald-400 hover:bg-emerald-50/30"
          : "cursor-pointer border-teal-300 bg-[#faf8f5] hover:border-emerald-500 hover:bg-emerald-50/40";

  return (
    <div className="space-y-2">
      <div
        role="button"
        tabIndex={isDisabled ? -1 : 0}
        aria-disabled={isDisabled}
        aria-label={actionLabel}
        onClick={triggerFileDialog}
        onKeyDown={handleKeyDown}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`rounded-xl border-2 border-dashed p-3.5 transition-all outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${containerStyle}`}
      >
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={accept}
          disabled={isDisabled}
          onChange={(e) => {
            const file = e.target.files?.[0] ?? null;
            e.target.value = "";
            processFile(file);
          }}
          className="sr-only"
        />

        <div className="flex items-center gap-3">
          {/* Preview thumbnail or icon */}
          {selectedFile?.previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={selectedFile.previewUrl}
              alt={`Pratinjau ${selectedFile.name}`}
              className="h-12 w-12 shrink-0 rounded-lg border border-slate-200 object-cover bg-white"
            />
          ) : (
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                isDragging
                  ? "bg-emerald-600 text-white"
                  : isUploading
                    ? "bg-blue-100 text-blue-700"
                    : status === "verified"
                      ? "bg-emerald-100 text-emerald-700"
                      : status === "rejected" || displayedError
                        ? "bg-rose-100 text-rose-700"
                        : "bg-teal-100 text-teal-800"
              }`}
            >
              {isUploading ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : isDragging ? (
                <UploadCloud className="h-5 w-5" />
              ) : status === "verified" ? (
                <CheckCircle2 className="h-5 w-5" />
              ) : status === "rejected" ? (
                <RefreshCw className="h-5 w-5" />
              ) : (
                <Camera className="h-5 w-5" />
              )}
            </div>
          )}

          {/* Copy + Metadata */}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-slate-900">
              {isUploading
                ? "Mengunggah & memverifikasi dengan Gemini AI..."
                : isDragging
                  ? "Lepaskan file di sini untuk mengunggah"
                  : actionLabel}
            </p>

            {selectedFile ? (
              <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-600 truncate">
                <FileImage className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span className="truncate font-medium">{selectedFile.name}</span>
                <span className="shrink-0 text-slate-400">
                  ({formatBytes(selectedFile.size)})
                </span>
              </p>
            ) : (
              <p className="mt-0.5 text-[11px] text-slate-500 leading-snug">
                {helperText}
              </p>
            )}
          </div>
        </div>
      </div>

      {displayedError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-rose-600" />
          <span>{displayedError}</span>
        </div>
      )}
    </div>
  );
}
