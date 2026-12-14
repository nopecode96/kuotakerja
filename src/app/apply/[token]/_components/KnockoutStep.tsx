"use client";

import { useState } from "react";
import { AlertCircle, ArrowRight, Loader2 } from "lucide-react";
import type { KnockoutAnswerValue, KnockoutQuestion } from "@/lib/screening";

type KnockoutStepProps = {
  token: string;
  initialFullName: string | null;
  initialDomicile: string | null;
  questions: KnockoutQuestion[];
  onPassed: (fullName: string) => void;
  onFailed: (reason: string) => void;
};

export function KnockoutStep({
  token,
  initialFullName,
  initialDomicile,
  questions,
  onPassed,
  onFailed,
}: KnockoutStepProps) {
  const [fullName, setFullName] = useState(initialFullName ?? "");
  const [domicile, setDomicile] = useState(initialDomicile ?? "");
  const [answers, setAnswers] = useState<Record<string, KnockoutAnswerValue>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setAnswer = (questionId: string, value: KnockoutAnswerValue) => {
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (fullName.trim().length < 2) {
      setError("Mohon isi nama lengkap Anda sesuai KTP.");
      return;
    }

    for (const q of questions) {
      const val = answers[q.id];
      if (val === undefined || val === null || String(val).trim() === "") {
        setError(`Mohon jawab pertanyaan: "${q.question}"`);
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/apply/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SUBMIT_KNOCKOUT",
          fullName: fullName.trim(),
          domicile: domicile.trim() || undefined,
          answers,
        }),
      });

      const data = (await res.json()) as {
        passed?: boolean;
        rejectionReason?: string | null;
        error?: string;
      };

      if (!res.ok) {
        setError(data.error || "Terjadi kesalahan. Silakan coba lagi.");
        return;
      }

      if (data.passed) {
        onPassed(fullName.trim());
      } else {
        onFailed(
          data.rejectionReason ||
            "Mohon maaf, kualifikasi Anda belum sesuai dengan kriteria posisi ini."
        );
      }
    } catch {
      setError("Gagal terhubung ke server. Periksa koneksi internet Anda.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-4">
        <h2 className="text-base font-semibold text-slate-900">
          Data Diri Singkat
        </h2>

        <div>
          <label
            htmlFor="fullName"
            className="block text-sm font-medium text-slate-700 mb-1.5"
          >
            Nama Lengkap (sesuai KTP) <span className="text-rose-600">*</span>
          </label>
          <input
            id="fullName"
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Contoh: Ahmad Fauzi"
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
          />
        </div>

        <div>
          <label
            htmlFor="domicile"
            className="block text-sm font-medium text-slate-700 mb-1.5"
          >
            Domisili (Kota / Kecamatan)
          </label>
          <input
            id="domicile"
            type="text"
            value={domicile}
            onChange={(e) => setDomicile(e.target.value)}
            placeholder="Contoh: Coblong, Kota Bandung"
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
          />
        </div>
      </div>

      {questions.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-4">
          <h2 className="text-base font-semibold text-slate-900">
            Pertanyaan Persyaratan Wajib
          </h2>

          {questions.map((q, index) => (
            <div
              key={q.id}
              className="space-y-2 border-t border-slate-100 pt-3 first:border-t-0 first:pt-0"
            >
              <p className="text-sm font-medium text-slate-800">
                {index + 1}. {q.question}{" "}
                <span className="text-rose-600">*</span>
              </p>

              {q.type === "YES_NO" && (
                <div className="grid grid-cols-2 gap-2.5">
                  {["YA", "TIDAK"].map((opt) => {
                    const selected = answers[q.id] === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setAnswer(q.id, opt)}
                        className={`rounded-lg border px-4 py-3 text-sm font-semibold transition-colors ${
                          selected
                            ? "border-blue-600 bg-blue-50 text-blue-700 ring-2 ring-blue-100"
                            : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {opt === "YA" ? "Ya" : "Tidak"}
                      </button>
                    );
                  })}
                </div>
              )}

              {(q.type === "MIN_NUMBER" || q.type === "MAX_NUMBER") && (
                <input
                  type="number"
                  inputMode="numeric"
                  value={answers[q.id] !== undefined ? String(answers[q.id]) : ""}
                  onChange={(e) =>
                    setAnswer(
                      q.id,
                      e.target.value === "" ? "" : Number(e.target.value)
                    )
                  }
                  placeholder="Masukkan angka"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              )}

              {q.type === "CHOICE" && q.options && (
                <div className="space-y-2">
                  {q.options.map((opt) => {
                    const selected = answers[q.id] === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setAnswer(q.id, opt)}
                        className={`w-full rounded-lg border px-3.5 py-2.5 text-left text-sm font-medium transition-colors ${
                          selected
                            ? "border-blue-600 bg-blue-50 text-blue-700 ring-2 ring-blue-100"
                            : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 disabled:opacity-60"
      >
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Memeriksa Persyaratan...
          </>
        ) : (
          <>
            Lanjut ke Unggah Dokumen
            <ArrowRight className="h-4 w-4" />
          </>
        )}
      </button>
    </form>
  );
}
