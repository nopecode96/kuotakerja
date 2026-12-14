"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { DocumentType } from "@prisma/client";
import { AlertCircle, ArrowLeft, Loader2, Save } from "lucide-react";
import {
  LocationAutocomplete,
  type LocationOptionValue,
} from "@/components/ui/location-autocomplete";
import { JOB_CATEGORIES } from "@/lib/regions";
import { DOCUMENT_META } from "@/lib/screening";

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

type EditProjectFormProps = {
  project: {
    id: string;
    code: string;
    title: string;
    category: string | null;
    clientName: string | null;
    location: string | null;
    primaryLocation: LocationOptionValue | null;
    placementLocations: LocationOptionValue[];
    description: string | null;
    requiredDocuments: DocumentType[];
  };
};

export function EditProjectForm({ project }: EditProjectFormProps) {
  const router = useRouter();
  const [title, setTitle] = useState(project.title);
  const [category, setCategory] = useState(project.category ?? "");
  const [clientName, setClientName] = useState(project.clientName ?? "");
  const [location, setLocation] = useState(project.location ?? "");
  const [primaryLocation, setPrimaryLocation] =
    useState<LocationOptionValue | null>(project.primaryLocation);
  const [placementLocations, setPlacementLocations] = useState<
    LocationOptionValue[]
  >(project.placementLocations);
  const [description, setDescription] = useState(project.description ?? "");
  const [requiredDocuments, setRequiredDocuments] = useState<DocumentType[]>(
    project.requiredDocuments
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleDoc(doc: DocumentType) {
    setRequiredDocuments((prev) =>
      prev.includes(doc) ? prev.filter((d) => d !== doc) : [...prev, doc]
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (requiredDocuments.length === 0) {
      setError("Pilih minimal 1 dokumen wajib.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/projects/${project.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          category: category || null,
          clientName: clientName || null,
          location: location || null,
          provinceId: primaryLocation?.provinceId ?? null,
          regencyId: primaryLocation?.regencyId ?? null,
          districtId: primaryLocation?.districtId ?? null,
          placementLocations: placementLocations.map((pl) => ({
            provinceId: pl.provinceId,
            regencyId: pl.regencyId,
            districtId: pl.districtId,
          })),
          description: description || null,
          requiredDocuments,
        }),
      });

      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Gagal memperbarui proyek.");
        return;
      }

      router.push("/projects");
      router.refresh();
    } catch {
      setError("Gagal terhubung ke server.");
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
          Kembali ke Proyek
        </Link>
        <span className="rounded-lg bg-[#faf8f5] border border-slate-200 px-3 py-1.5 font-mono text-xs font-bold text-slate-800">
          {project.code}
        </span>
      </div>

      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs space-y-4">
        <h2 className="text-base font-bold text-slate-900">
          Detail Posisi, Klien &amp; Area Penempatan
        </h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Judul Posisi <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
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
              placeholder="PT ..."
              className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            />
          </div>

          <div className="sm:col-span-2">
            <LocationAutocomplete
              id="edit-primary-location"
              label="Lokasi Penempatan Utama (Master Wilayah)"
              placeholder="Ketik kota, kabupaten, atau kecamatan..."
              includeDistricts
              value={primaryLocation}
              onChange={(next) => {
                setPrimaryLocation(next);
                if (next?.label) {
                  setLocation(next.label);
                } else if (!next) {
                  setLocation("");
                }
              }}
            />
          </div>

          <div className="sm:col-span-2">
            <LocationAutocomplete
              id="edit-multi-locations"
              multiple
              label="Multi-Lokasi Penempatan Tambahan (Opsional)"
              placeholder="Tambah kota atau provinsi penempatan lain..."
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
              className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
            Deskripsi Singkat Posisi
          </label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
          />
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs space-y-3">
        <h2 className="text-base font-bold text-slate-900">
          Dokumen Wajib (AI Vision)
        </h2>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {ALL_DOC_TYPES.map((doc) => {
            const checked = requiredDocuments.includes(doc);
            const meta = DOCUMENT_META[doc];
            return (
              <label
                key={doc}
                className={`flex min-h-[48px] items-center gap-3 rounded-xl border p-3 cursor-pointer transition-colors ${
                  checked
                    ? "border-emerald-600 bg-emerald-50/70"
                    : "border-slate-200 bg-white hover:bg-slate-50"
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleDoc(doc)}
                  className="h-4 w-4 accent-emerald-600"
                />
                <span className="text-sm font-semibold text-slate-900">
                  {meta.label}
                </span>
              </label>
            );
          })}
        </div>
      </section>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
      >
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Menyimpan Perubahan...
          </>
        ) : (
          <>
            <Save className="h-4 w-4" />
            Simpan Perubahan Proyek
          </>
        )}
      </button>
    </form>
  );
}
