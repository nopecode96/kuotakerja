import { DocumentType } from "@prisma/client";
import { z } from "zod";

export const KnockoutQuestionSchema = z.object({
  id: z.string().min(1),
  question: z.string().min(1),
  type: z.enum(["YES_NO", "MIN_NUMBER", "MAX_NUMBER", "CHOICE"]),
  expectedAnswer: z.union([z.string(), z.number(), z.boolean()]),
  options: z.array(z.string()).optional(),
  failReason: z.string().optional(),
});

export type KnockoutQuestion = z.infer<typeof KnockoutQuestionSchema>;

export const KnockoutQuestionsArraySchema = z.array(KnockoutQuestionSchema);

export function parseKnockoutQuestions(raw: unknown): KnockoutQuestion[] {
  const parsed = KnockoutQuestionsArraySchema.safeParse(raw);
  return parsed.success ? parsed.data : [];
}

export type KnockoutAnswerValue = string | number | boolean;

export type KnockoutEvaluationResult = {
  passed: boolean;
  failureReason: string | null;
  breakdown: Array<{
    questionId: string;
    question: string;
    answer: KnockoutAnswerValue | null;
    passed: boolean;
    reason?: string;
  }>;
};

/**
 * Evaluates submitted candidate answers against the project's knockout rules.
 */
export function evaluateKnockoutQuestions(
  questions: KnockoutQuestion[],
  answers: Record<string, KnockoutAnswerValue>
): KnockoutEvaluationResult {
  const breakdown: KnockoutEvaluationResult["breakdown"] = [];
  let firstFailureReason: string | null = null;

  for (const q of questions) {
    const rawAnswer = answers[q.id];
    if (
      rawAnswer === undefined ||
      rawAnswer === null ||
      String(rawAnswer).trim() === ""
    ) {
      const reason =
        q.failReason ?? `Pertanyaan "${q.question}" wajib dijawab.`;
      breakdown.push({
        questionId: q.id,
        question: q.question,
        answer: null,
        passed: false,
        reason,
      });
      if (!firstFailureReason) firstFailureReason = reason;
      continue;
    }

    let passed = false;

    if (q.type === "YES_NO") {
      const expected = String(q.expectedAnswer).trim().toUpperCase();
      const actual = String(rawAnswer).trim().toUpperCase();
      passed = actual === expected;
    } else if (q.type === "MIN_NUMBER") {
      const minVal = Number(q.expectedAnswer);
      const actualVal = Number(rawAnswer);
      passed = Number.isFinite(actualVal) && actualVal >= minVal;
    } else if (q.type === "MAX_NUMBER") {
      const maxVal = Number(q.expectedAnswer);
      const actualVal = Number(rawAnswer);
      passed = Number.isFinite(actualVal) && actualVal <= maxVal;
    } else if (q.type === "CHOICE") {
      passed =
        String(rawAnswer).trim().toLowerCase() ===
        String(q.expectedAnswer).trim().toLowerCase();
    }

    const reason = passed
      ? undefined
      : (q.failReason ?? `Kriteria tidak terpenuhi untuk: ${q.question}`);

    breakdown.push({
      questionId: q.id,
      question: q.question,
      answer: rawAnswer,
      passed,
      ...(reason ? { reason } : {}),
    });

    if (!passed && !firstFailureReason && reason) {
      firstFailureReason = reason;
    }
  }

  return {
    passed: firstFailureReason === null,
    failureReason: firstFailureReason,
    breakdown,
  };
}

export const DOCUMENT_META: Record<
  DocumentType,
  { label: string; description: string }
> = {
  KTP: {
    label: "e-KTP",
    description: "Foto e-KTP asli, pastikan NIK dan nama terbaca jelas.",
  },
  SIM: {
    label: "SIM (A / B / C)",
    description: "Foto SIM asli yang masih berlaku (belum kedaluwarsa).",
  },
  SKCK: {
    label: "SKCK Aktif",
    description: "Foto SKCK kepolisian dengan tanggal masa berlaku terlihat.",
  },
  IJAZAH: {
    label: "Ijazah Terakhir",
    description: "Foto ijazah pendidikan terakhir yang jelas dan tidak terpotong.",
  },
  PAKLARING: {
    label: "Paklaring / Surat Pengalaman Kerja",
    description: "Foto surat keterangan kerja dari perusahaan sebelumnya.",
  },
  SURAT_SEHAT: {
    label: "Surat Keterangan Sehat",
    description: "Foto surat keterangan sehat dari dokter / puskesmas / klinik.",
  },
  SERTIFIKAT: {
    label: "Sertifikat Kompetensi (mis. Gada Pratama / K3)",
    description: "Foto sertifikat keahlian atau pelatihan resmi yang dipersyaratkan.",
  },
  PAS_FOTO: {
    label: "Pas Foto Terbaru",
    description: "Foto wajah formal menghadap kamera dengan pencahayaan terang.",
  },
};
