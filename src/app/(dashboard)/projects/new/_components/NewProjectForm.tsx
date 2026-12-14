"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { DocumentType } from "@prisma/client";
import { AlertCircle, ArrowLeft, Loader2, Plus, Trash2 } from "lucide-react";
import { DOCUMENT_META } from "@/lib/screening";
import { JOB_CATEGORIES } from "@/lib/regions";
import {
  LocationAutocomplete,
  type LocationOptionValue,
} from "@/components/ui/location-autocomplete";

type KnockoutDraft = {
  id: string;
  question: string;
  type: "YES_NO" | "MIN_NUMBER" | "MAX_NUMBER";
  expectedAnswer: string;
  failReason: string;
};

type SlotDraft = {
  startTime: string;
  endTime: string;
  locationOrLink: string;
  interviewerName: string;
};

const ALL_DOC_TYPES: DocumentType[] = [
  "KTP",
  "SIM",
  "SKCK",
  "SERTIFIKAT",
  "IJAZAH",
  "PAKLARING",
  "SURAT_SEHAT",
  "PAS_FOTO",
];

type NewProjectFormProps = {
  tenantId: string;
  defaultTomorrowStart: string;
  defaultTomorrowEnd: string;
};

export function NewProjectForm({
  tenantId,
  defaultTomorrowStart,
  defaultTomorrowEnd,
}: NewProjectFormProps) {
  const router = useRouter();
  const [code, setCode] = useState("#");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("");
  const [clientName, setClientName] = useState("");
  const [location, setLocation] = useState("");
  const [primaryLocation, setPrimaryLocation] =
    useState<LocationOptionValue | null>(null);
  const [placementLocations, setPlacementLocations] = useState<
    LocationOptionValue[]
  >([]);
  const [description, setDescription] = useState("");

  const [requiredDocuments, setRequiredDocuments] = useState<DocumentType[]>([
    "KTP",
    "SKCK",
  ]);

  const [questions, setQuestions] = useState<KnockoutDraft[]>([
    {
      id: "q_1",
      question: "Apakah Anda bersedia bekerja sistem shift?",
      type: "YES_NO",
      expectedAnswer: "YA",
      failReason: "Posisi ini mewajibkan kesediaan bekerja sistem shift.",
    },
  ]);

  const [slots, setSlots] = useState<SlotDraft[]>([
    {
      startTime: defaultTomorrowStart,
      endTime: defaultTomorrowEnd,
      locationOrLink: "",
      interviewerName: "",
    },
  ]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleDoc(doc: DocumentType) {
    setRequiredDocuments((prev) =>
      prev.includes(doc) ? prev.filter((d) => d !== doc) : [...prev, doc]
    );
  }

  function addQuestion() {
    setQuestions((prev) => [
      ...prev,
      {
        id: `q_${Date.now()}`,
        question: "",
        type: "YES_NO",
        expectedAnswer: "YA",
        failReason: "",
      },
    ]);
  }

  function updateQuestion(idx: number, patch: Partial<KnockoutDraft>) {
    setQuestions((prev) =>
      prev.map((q, i) => (i === idx ? { ...q, ...patch } : q))
    );
  }

  function removeQuestion(idx: number) {
    setQuestions((prev) => prev.filter((_, i) => i !== idx));
  }

  function addSlot() {
    setSlots((prev) => [
      ...prev,
      {
        startTime: defaultTomorrowStart,
        endTime: defaultTomorrowEnd,
        locationOrLink: prev[0]?.locationOrLink ?? "",
        interviewerName: prev[0]?.interviewerName ?? "",
      },
    ]);
  }

  function updateSlot(idx: number, patch: Partial<SlotDraft>) {
    setSlots((prev) =>
      prev.map((s, i) => (i === idx ? { ...s, ...patch } : s))
    );
  }

  function removeSlot(idx: number) {
    setSlots((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (requiredDocuments.length === 0) {
      setError("Pilih minimal 1 dokumen wajib.");
      return;
    }

    const formattedQuestions = questions
      .filter((q) => q.question.trim().length > 0)
      .map((q) => ({
        id: q.id,
        question: q.question.trim(),
        type: q.type,
        expectedAnswer:
          q.type === "MIN_NUMBER" || q.type === "MAX_NUMBER"
            ? Number(q.expectedAnswer)
            : q.expectedAnswer,
        ...(q.failReason.trim() ? { failReason: q.failReason.trim() } : {}),
      }));

    const validSlots = slots.filter((s) => s.startTime && s.endTime);

    setSubmitting(true);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId,
          code,
          title,
          category: category || undefined,
          clientName: clientName || undefined,
          location: location || undefined,
          provinceId: primaryLocation?.provinceId || undefined,
          regencyId: primaryLocation?.regencyId || undefined,
          districtId: primaryLocation?.districtId || undefined,
          placementLocations: placementLocations.map((pl) => ({
            provinceId: pl.provinceId,
            regencyId: pl.regencyId,
            districtId: pl.districtId,
          })),
          description: description || undefined,
          requiredDocuments,
          knockoutQuestions: formattedQuestions,
          initialSlots: validSlots,
        }),
      });

      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Gagal membuat proyek baru.");
        return;
      }

      router.push("/projects");
      router.refresh();
    } catch {
      setError("Koneksi ke server gagal.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6 max-w-3xl">
      <div className="flex items-center gap-3">
        <Link
          href="/projects"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali
        </Link>
      </div>

      {/* Section 1: Identitas Proyek */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs space-y-4">
        <h2 className="text-base font-bold text-slate-900">
          1. Informasi Proyek & Kode Kampanye WA
        </h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Kode Unik Kampanye <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="#DRIVER-JKT"
              className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 font-mono text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Dipakai pelamar saat mengirim pesan pembuka WhatsApp.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Judul Posisi <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Driver Box Engkel - Jakarta Timur"
              className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Kategori Pekerjaan
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            >
              <option value="">-- Pilih Kategori Pekerjaan --</option>
              {JOB_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Nama Perusahaan Klien
            </label>
            <input
              type="text"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="Contoh: PT Logistik Nusantara"
              className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            />
          </div>

          <div className="sm:col-span-2">
            <LocationAutocomplete
              id="project-primary-location"
              label="Lokasi Penempatan Utama (Wilayah Master Indonesia)"
              placeholder="Ketik kota, kabupaten, atau kecamatan (misal Bandung, Cikarang, Surabaya)..."
              includeDistricts
              value={primaryLocation}
              onChange={(next) => {
                setPrimaryLocation(next);
                if (next?.label) {
                  setLocation(next.label);
                }
              }}
            />
          </div>

          <div className="sm:col-span-2">
            <LocationAutocomplete
              id="project-multi-locations"
              multiple
              label="Area Penempatan Tambahan (Opsional, Multi-Lokasi)"
              placeholder="Tambah kota atau provinsi penempatan lain untuk lowongan ini..."
              helperText="Gunakan jika proyek membutuhkan kandidat dari lebih dari satu kota/area."
              values={placementLocations}
              onChange={setPlacementLocations}
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Catatan Alamat / Gedung Spesifik (Opsional)
            </label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Otomatis terisi dari lokasi master, dapat ditambah nama gedung/kawasan industri"
              className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Catatan / Deskripsi Singkat
          </label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Informasi ringkas shift, gaji pokok, atau kualifikasi tambahan..."
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
          />
        </div>
      </section>

      {/* Section 2: Required Documents */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            2. Dokumen Wajib (Verifikasi AI Vision)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Pelamar harus mengunggah seluruh dokumen yang dicentang hingga lolos verifikasi Gemini AI.
          </p>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2">
          {ALL_DOC_TYPES.map((docType) => {
            const checked = requiredDocuments.includes(docType);
            const meta = DOCUMENT_META[docType];
            return (
              <label
                key={docType}
                className={`flex min-h-[52px] cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors ${
                  checked
                    ? "border-emerald-600 bg-emerald-50/50"
                    : "border-slate-200 bg-white hover:bg-slate-50"
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleDoc(docType)}
                  className="mt-1 h-4 w-4 accent-emerald-600"
                />
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {meta.label}
                  </p>
                  <p className="text-xs text-slate-500">{meta.description}</p>
                </div>
              </label>
            );
          })}
        </div>
      </section>

      {/* Section 3: Knockout Questions */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              3. Pertanyaan Syarat Mutlak (Knockout)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Pelamar yang tidak memenuhi syarat langsung mendapat penolakan sopan sebelum unggah dokumen.
            </p>
          </div>
          <button
            type="button"
            onClick={addQuestion}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100"
          >
            <Plus className="h-3.5 w-3.5" />
            Tambah Syarat
          </button>
        </div>

        <div className="space-y-3">
          {questions.map((q, idx) => (
            <div
              key={q.id}
              className="rounded-xl border border-slate-200 bg-[#faf8f5] p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700">
                  Pertanyaan #{idx + 1}
                </span>
                <button
                  type="button"
                  onClick={() => removeQuestion(idx)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:underline"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Hapus
                </button>
              </div>

              <input
                type="text"
                value={q.question}
                onChange={(e) =>
                  updateQuestion(idx, { question: e.target.value })
                }
                placeholder="Tulis pertanyaan syarat mutlak..."
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm"
              />

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Tipe Validasi
                  </label>
                  <select
                    value={q.type}
                    onChange={(e) => {
                      const nextType = e.target.value as KnockoutDraft["type"];
                      updateQuestion(idx, {
                        type: nextType,
                        expectedAnswer:
                          nextType === "YES_NO" ? "YA" : "18",
                      });
                    }}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="YES_NO">Ya / Tidak</option>
                    <option value="MIN_NUMBER">Angka Minimal (&gt;=)</option>
                    <option value="MAX_NUMBER">Angka Maksimal (&lt;=)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Jawaban Lolos
                  </label>
                  {q.type === "YES_NO" ? (
                    <select
                      value={q.expectedAnswer}
                      onChange={(e) =>
                        updateQuestion(idx, { expectedAnswer: e.target.value })
                      }
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="YA">Ya</option>
                      <option value="TIDAK">Tidak</option>
                    </select>
                  ) : (
                    <input
                      type="number"
                      value={q.expectedAnswer}
                      onChange={(e) =>
                        updateQuestion(idx, { expectedAnswer: e.target.value })
                      }
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  )}
                </div>
              </div>

              <input
                type="text"
                value={q.failReason}
                onChange={(e) =>
                  updateQuestion(idx, { failReason: e.target.value })
                }
                placeholder="Pesan penolakan sopan jika gagal (opsional)"
                className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs"
              />
            </div>
          ))}
        </div>
      </section>

      {/* Section 4: Initial Interview Slots */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              4. Slot Jadwal Interview Awal (WIB)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Anda juga dapat menambah slot kapan saja melalui halaman Kelola Slot.
            </p>
          </div>
          <button
            type="button"
            onClick={addSlot}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
          >
            <Plus className="h-3.5 w-3.5" />
            Tambah Slot
          </button>
        </div>

        <div className="space-y-3">
          {slots.map((slot, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-slate-200 bg-[#faf8f5] p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">
                  Slot #{idx + 1}
                </span>
                <button
                  type="button"
                  onClick={() => removeSlot(idx)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:underline"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Hapus
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Mulai (WIB)
                  </label>
                  <input
                    type="datetime-local"
                    value={slot.startTime}
                    onChange={(e) =>
                      updateSlot(idx, { startTime: e.target.value })
                    }
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Selesai (WIB)
                  </label>
                  <input
                    type="datetime-local"
                    value={slot.endTime}
                    onChange={(e) =>
                      updateSlot(idx, { endTime: e.target.value })
                    }
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Lokasi / Link Meet
                  </label>
                  <input
                    type="text"
                    value={slot.locationOrLink}
                    onChange={(e) =>
                      updateSlot(idx, { locationOrLink: e.target.value })
                    }
                    placeholder="Jl. Asia Afrika No. 88 / Google Meet"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Pewawancara
                  </label>
                  <input
                    type="text"
                    value={slot.interviewerName}
                    onChange={(e) =>
                      updateSlot(idx, { interviewerName: e.target.value })
                    }
                    placeholder="Contoh: Budi Santoso (HR)"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <AlertCircle className="h-4.5 w-4.5 shrink-0 mt-0.5 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-3">
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-60"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Menyimpan Proyek...
            </>
          ) : (
            "Simpan & Aktifkan Proyek"
          )}
        </button>
      </div>
    </form>
  );
}
