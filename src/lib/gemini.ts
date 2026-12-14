import { GoogleGenAI } from "@google/genai";
import { DocumentType } from "@prisma/client";
import { z } from "zod";
import { env, EnvValidationError, getGeminiApiKey } from "@/lib/env";
import { readStoredDocument } from "@/lib/storage";

export const GeminiExtractedDataSchema = z.object({
  fullName: z.string().optional(),
  idNumber: z.string().optional(),
  domicile: z.string().optional(),
  issuingAuthority: z.string().optional(),
  classOrGrade: z.string().optional(),
});

export const GeminiDocumentResultSchema = z.object({
  isReadable: z.boolean(),
  detectedType: z.string(),
  typeMatches: z.boolean(),
  expiryDate: z.string().nullable(),
  isExpired: z.boolean(),
  extractedData: GeminiExtractedDataSchema,
  failureReason: z.string().nullable(),
});

export type GeminiDocumentResult = z.infer<typeof GeminiDocumentResultSchema>;

export type VerifiedDocumentResult = GeminiDocumentResult & {
  verified: boolean;
  parsedExpiryDate: Date | null;
};

export const CandidateAiScreeningSchema = z.object({
  matchScore: z.number().min(0).max(100),
  summary: z.string(),
  strengths: z.array(z.string()),
  concerns: z.array(z.string()),
});

export type CandidateAiScreeningResult = z.infer<
  typeof CandidateAiScreeningSchema
>;

export const CvExtractedDataSchema = z.object({
  fullName: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().optional(),
  domicile: z.string().optional(),
  education: z.string().optional(),
  experienceYears: z.number().nullable().optional(),
  skills: z.array(z.string()),
  recentRoles: z.array(z.string()),
  summary: z.string(),
});

export type CvExtractedData = z.infer<typeof CvExtractedDataSchema>;

const DOCUMENT_GUIDANCE: Record<DocumentType, string> = {
  KTP: "Indonesian e-KTP (Kartu Tanda Penduduk). Check NIK (16 digits), fullName, and domicile/alamat. Indonesian e-KTP is valid for life (Seumur Hidup), so expiryDate=null and isExpired=false.",
  SIM: "Indonesian Driver's License (SIM A/B1/B2/C). Check readability, license number, fullName, classOrGrade (e.g. SIM A, SIM C), and 'Berlaku s/d' expiry date (return ISO YYYY-MM-DD).",
  SKCK: "Indonesian Police Clearance Certificate (SKCK). Check readability, fullName, issuingAuthority (Polres/Polda/Polsek), and 'Berlaku sampai dengan' expiry date (return ISO YYYY-MM-DD).",
  IJAZAH:
    "Indonesian educational diploma (Ijazah). Check readability, graduate fullName, issuingAuthority (school/university), and graduation info. No expiry date (expiryDate=null, isExpired=false).",
  PAKLARING:
    "Indonesian employment reference letter (Paklaring). Check readability, fullName, and issuing company. No expiry date (expiryDate=null, isExpired=false).",
  SURAT_SEHAT:
    "Indonesian medical certificate (Surat Keterangan Sehat). Check readability, fullName, issuing clinic/hospital, and validity/expiry date if stated.",
  SERTIFIKAT:
    "Indonesian professional or security training certificate (e.g. Gada Pratama, Gada Madya, K3, Operator SIO/Forklift). Check readability, fullName, certificate number, issuingAuthority, and expiryDate if present (null if lifetime).",
  PAS_FOTO:
    "Formal portrait photograph (Pas Foto). Must clearly show a single candidate's face clearly and upright, not an ID card or screenshot. expiryDate=null, isExpired=false.",
};

function getTodayWibIsoDate(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function parseIsoDateStrict(dateStr: string | null): Date | null {
  if (!dateStr) return null;
  const match = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const parsed = new Date(`${match[1]}-${match[2]}-${match[3]}T23:59:59+07:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function getSafeGeminiClient(): GoogleGenAI {
  const apiKey = getGeminiApiKey();
  return new GoogleGenAI({ apiKey });
}

function getModelSequence(): string[] {
  const configured = env.GEMINI_MODEL;
  return Array.from(new Set([configured, "gemini-3.5-flash-lite"]));
}

async function runWithRetry<T>(fn: (model: string) => Promise<T>): Promise<T> {
  const models = getModelSequence();
  let lastError: unknown = null;

  for (const model of models) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        return await fn(model);
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        const transient =
          msg.includes("429") ||
          msg.includes("503") ||
          msg.includes("500") ||
          msg.includes("ECONNRESET");
        if (!transient) break;
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      }
    }
  }

  throw lastError;
}

/**
 * Reads an uploaded applicant document from STORAGE_DIR and verifies it with Gemini Vision
 * over the Interactions API using structured JSON output.
 */
export async function verifyDocumentImage(params: {
  filePath: string;
  mimeType: string;
  expectedType: DocumentType;
  candidateFullName?: string | null;
}): Promise<VerifiedDocumentResult> {
  const ai = getSafeGeminiClient();
  const imageBuffer = await readStoredDocument(params.filePath);
  const base64Image = imageBuffer.toString("base64");
  const todayWib = getTodayWibIsoDate();

  const prompt = [
    "You are an expert Indonesian HR document verification officer.",
    `Today's date in Asia/Jakarta (WIB) is ${todayWib}.`,
    `Expected document type: ${params.expectedType}.`,
    params.candidateFullName
      ? `Applicant name on record: ${params.candidateFullName}.`
      : null,
    `Document rules: ${DOCUMENT_GUIDANCE[params.expectedType]}`,
    "",
    "Analyze the attached image and return JSON matching the schema:",
    "- isReadable: false if blurry, dark, cropped, or illegible.",
    "- detectedType: detected document type (KTP, SIM, SKCK, IJAZAH, PAKLARING, SURAT_SEHAT, SERTIFIKAT, PAS_FOTO, OTHER, or UNREADABLE).",
    `- typeMatches: true ONLY if this is genuinely a ${params.expectedType}.`,
    "- expiryDate: ISO YYYY-MM-DD string if an expiry date exists on the document, else null.",
    `- isExpired: true if expiryDate is strictly before ${todayWib}, else false.`,
    "- extractedData: populate fullName, idNumber, domicile, issuingAuthority, classOrGrade when visible.",
    "- failureReason: polite, actionable Indonesian explanation if isReadable=false, typeMatches=false, or isExpired=true; otherwise null.",
  ]
    .filter((line): line is string => line !== null)
    .join("\n");

  const interaction = await runWithRetry((model) =>
    ai.interactions.create({
      model,
      store: false,
      input: [
        { type: "text", text: prompt },
        {
          type: "image",
          data: base64Image,
          mime_type: params.mimeType as "image/jpeg" | "image/png" | "image/webp",
        },
      ],
      generation_config: {
        temperature: 0.1,
      },
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            isReadable: { type: "boolean" },
            detectedType: { type: "string" },
            typeMatches: { type: "boolean" },
            expiryDate: { type: ["string", "null"] },
            isExpired: { type: "boolean" },
            extractedData: {
              type: "object",
              properties: {
                fullName: { type: "string" },
                idNumber: { type: "string" },
                domicile: { type: "string" },
                issuingAuthority: { type: "string" },
                classOrGrade: { type: "string" },
              },
            },
            failureReason: { type: ["string", "null"] },
          },
          required: [
            "isReadable",
            "detectedType",
            "typeMatches",
            "expiryDate",
            "isExpired",
            "extractedData",
            "failureReason",
          ],
        },
      },
    })
  );

  const rawText = interaction.output_text;
  if (!rawText) {
    throw new Error("Gemini Vision returned an empty response.");
  }

  const parsed = GeminiDocumentResultSchema.parse(JSON.parse(rawText));
  const parsedExpiryDate = parseIsoDateStrict(parsed.expiryDate);

  // Deterministic server-side expiry check against WIB today
  const serverExpired =
    parsedExpiryDate !== null &&
    parsed.expiryDate !== null &&
    parsed.expiryDate < todayWib;

  const isExpired = parsed.isExpired || serverExpired;
  const verified = parsed.isReadable && parsed.typeMatches && !isExpired;

  let failureReason = parsed.failureReason;
  if (!verified && !failureReason) {
    if (!parsed.isReadable) {
      failureReason = `Foto dokumen ${params.expectedType} buram atau kurang jelas. Mohon foto ulang di tempat terang.`;
    } else if (!parsed.typeMatches) {
      failureReason = `Dokumen terdeteksi sebagai ${parsed.detectedType}, bukan ${params.expectedType}. Mohon unggah dokumen yang sesuai.`;
    } else if (isExpired) {
      failureReason = `Masa berlaku ${params.expectedType} sudah habis (${parsed.expiryDate ?? "kedaluwarsa"}). Mohon unggah dokumen yang masih aktif.`;
    }
  }

  return {
    ...parsed,
    isExpired,
    failureReason: verified ? null : failureReason,
    verified,
    parsedExpiryDate,
  };
}

/**
 * Extracts structured work history, education, skills, and domicile from CV/Paklaring/Ijazah images.
 * Returns null safely if GEMINI_API_KEY is missing or extraction fails.
 */
export async function extractCvDocumentWithAi(params: {
  filePath: string;
  mimeType: string;
  docType: DocumentType;
}): Promise<CvExtractedData | null> {
  try {
    const ai = getSafeGeminiClient();
    const imageBuffer = await readStoredDocument(params.filePath);
    const base64Image = imageBuffer.toString("base64");

    const interaction = await runWithRetry((model) =>
      ai.interactions.create({
        model,
        store: false,
        input: [
          {
            type: "text",
            text: `Extract candidate profile & career data from this Indonesian ${params.docType} document into structured JSON. Write summary in concise Bahasa Indonesia.`,
          },
          {
            type: "image",
            data: base64Image,
            mime_type: params.mimeType as
              | "image/jpeg"
              | "image/png"
              | "image/webp",
          },
        ],
        generation_config: { temperature: 0.1 },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              fullName: { type: "string" },
              phone: { type: "string" },
              email: { type: "string" },
              domicile: { type: "string" },
              education: { type: "string" },
              experienceYears: { type: ["number", "null"] },
              skills: { type: "array", items: { type: "string" } },
              recentRoles: { type: "array", items: { type: "string" } },
              summary: { type: "string" },
            },
            required: ["skills", "recentRoles", "summary"],
          },
        },
      })
    );

    if (!interaction.output_text) return null;
    return CvExtractedDataSchema.parse(JSON.parse(interaction.output_text));
  } catch (err) {
    if (!(err instanceof EnvValidationError)) {
      console.warn("CV extraction skipped:", err);
    }
    return null;
  }
}

/**
 * Evaluates candidate suitability for a job opening using Gemini AI with deterministic fallback.
 */
export async function evaluateCandidateProfileWithAi(params: {
  candidate: {
    fullName: string | null;
    domicile: string | null;
    knockoutAnswers: unknown;
    cvExtractedData?: unknown;
    verifiedDocTypes: string[];
    requiredDocCount: number;
    locationMatchLabel: string;
  };
  project: {
    title: string;
    category: string | null;
    location: string | null;
    description: string | null;
  };
}): Promise<CandidateAiScreeningResult & { usedFallback: boolean }> {
  const buildFallback = (): CandidateAiScreeningResult & {
    usedFallback: boolean;
  } => {
    const docRatio =
      params.candidate.requiredDocCount > 0
        ? params.candidate.verifiedDocTypes.length /
          params.candidate.requiredDocCount
        : 1;
    const baseScore = Math.round(55 + docRatio * 35);
    const strengths = [
      `Lolos syarat mutlak untuk posisi ${params.project.title}`,
      ...(params.candidate.verifiedDocTypes.length > 0
        ? [
            `${params.candidate.verifiedDocTypes.length} dokumen terverifikasi (${params.candidate.verifiedDocTypes.join(", ")})`,
          ]
        : []),
      params.candidate.locationMatchLabel,
    ];
    const concerns =
      docRatio < 1
        ? ["Sebagian dokumen wajib masih menunggu verifikasi."]
        : [];
    return {
      matchScore: Math.min(98, baseScore),
      summary: `${params.candidate.fullName || "Kandidat"} memenuhi kualifikasi dasar posisi ${params.project.title}${params.candidate.domicile ? ` dengan domisili ${params.candidate.domicile}` : ""}.`,
      strengths,
      concerns,
      usedFallback: true,
    };
  };

  try {
    const ai = getSafeGeminiClient();
    const prompt = [
      "Anda adalah Senior Talent Recruiter Indonesia.",
      "Nilai kecocokan kandidat terhadap lowongan berikut dan buat ringkasan singkat (maksimal 2 kalimat) dalam Bahasa Indonesia.",
      `Lowongan: ${params.project.title} (Kategori: ${params.project.category || "-"}, Lokasi: ${params.project.location || "-"})`,
      params.project.description
        ? `Deskripsi: ${params.project.description}`
        : null,
      `Kandidat: ${params.candidate.fullName || "Pelamar"}`,
      `Domisili: ${params.candidate.domicile || "-"} (${params.candidate.locationMatchLabel})`,
      `Dokumen terverifikasi (${params.candidate.verifiedDocTypes.length}/${params.candidate.requiredDocCount}): ${params.candidate.verifiedDocTypes.join(", ") || "Belum ada"}`,
      params.candidate.knockoutAnswers
        ? `Hasil screening syarat wajib: ${JSON.stringify(params.candidate.knockoutAnswers)}`
        : null,
      params.candidate.cvExtractedData
        ? `Data CV terekstrak: ${JSON.stringify(params.candidate.cvExtractedData)}`
        : null,
    ]
      .filter(Boolean)
      .join("\n");

    const interaction = await runWithRetry((model) =>
      ai.interactions.create({
        model,
        store: false,
        input: prompt,
        generation_config: { temperature: 0.2 },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              matchScore: { type: "number" },
              summary: { type: "string" },
              strengths: { type: "array", items: { type: "string" } },
              concerns: { type: "array", items: { type: "string" } },
            },
            required: ["matchScore", "summary", "strengths", "concerns"],
          },
        },
      })
    );

    if (!interaction.output_text) return buildFallback();
    const parsed = CandidateAiScreeningSchema.parse(
      JSON.parse(interaction.output_text)
    );
    return {
      matchScore: Math.round(parsed.matchScore),
      summary: parsed.summary,
      strengths: parsed.strengths.slice(0, 4),
      concerns: parsed.concerns.slice(0, 3),
      usedFallback: false,
    };
  } catch (err) {
    if (!(err instanceof EnvValidationError)) {
      console.warn("AI candidate screening fallback triggered:", err);
    }
    return buildFallback();
  }
}

/**
 * Generates a polite Indonesian WhatsApp outreach/recruitment reply with rate-limit safe fallback.
 */
export async function draftWhatsAppRecruitmentReply(params: {
  agencyName: string;
  candidateName: string | null;
  projectTitle: string;
  projectCode: string;
  locationLabel?: string | null;
  recentAiDraftCountLastHour: number;
}): Promise<{ message: string; aiGenerated: boolean }> {
  const safeName = params.candidateName || "Rekan";
  const locText = params.locationLabel ? ` (${params.locationLabel})` : "";
  const fallbackMsg = `Halo *${safeName}*, tim rekrutmen *${params.agencyName}* membuka lowongan prioritas *${params.projectTitle}*${locText} (kode *${params.projectCode}*). Jika bersedia diproses cepat, silakan balas pesan dengan kode tersebut.`;

  // Guard API budget: limit AI drafting to 60 calls/hour per tenant
  if (params.recentAiDraftCountLastHour >= 60) {
    return { message: fallbackMsg, aiGenerated: false };
  }

  try {
    const ai = getSafeGeminiClient();
    const interaction = await runWithRetry((model) =>
      ai.interactions.create({
        model,
        store: false,
        input: `Tulis 1 pesan WhatsApp rekrutmen Bahasa Indonesia yang singkat, sopan, dan jelas (maks 3 kalimat, tanpa markdown berlebih) dari agensi "${params.agencyName}" untuk kandidat "${safeName}" mengenai lowongan "${params.projectTitle}"${locText} dengan kode wajib "${params.projectCode}". Akhiri dengan ajakan membalas kode tersebut.`,
        generation_config: { temperature: 0.3 },
      })
    );

    const text = interaction.output_text?.trim();
    if (!text) return { message: fallbackMsg, aiGenerated: false };
    return { message: text.slice(0, 600), aiGenerated: true };
  } catch {
    return { message: fallbackMsg, aiGenerated: false };
  }
}
