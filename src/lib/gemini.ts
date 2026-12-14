import { GoogleGenAI, Type } from "@google/genai";
import { DocumentType } from "@prisma/client";
import { z } from "zod";
import { getGeminiApiKey } from "@/lib/env";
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

/**
 * Reads an uploaded applicant document from STORAGE_DIR and verifies it with Gemini 2.5 Flash Vision
 * using structured JSON output.
 */
export async function verifyDocumentImage(params: {
  filePath: string;
  mimeType: string;
  expectedType: DocumentType;
  candidateFullName?: string | null;
}): Promise<VerifiedDocumentResult> {
  const apiKey = getGeminiApiKey();
  const ai = new GoogleGenAI({ apiKey });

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

  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: [
      {
        role: "user",
        parts: [
          { text: prompt },
          {
            inlineData: {
              mimeType: params.mimeType,
              data: base64Image,
            },
          },
        ],
      },
    ],
    config: {
      temperature: 0.1,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          isReadable: { type: Type.BOOLEAN },
          detectedType: { type: Type.STRING },
          typeMatches: { type: Type.BOOLEAN },
          expiryDate: { type: Type.STRING, nullable: true },
          isExpired: { type: Type.BOOLEAN },
          extractedData: {
            type: Type.OBJECT,
            properties: {
              fullName: { type: Type.STRING },
              idNumber: { type: Type.STRING },
              domicile: { type: Type.STRING },
              issuingAuthority: { type: Type.STRING },
              classOrGrade: { type: Type.STRING },
            },
          },
          failureReason: { type: Type.STRING, nullable: true },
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
  });

  const rawText = response.text;
  if (!rawText) {
    throw new Error("Gemini 2.5 Flash returned an empty response.");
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
