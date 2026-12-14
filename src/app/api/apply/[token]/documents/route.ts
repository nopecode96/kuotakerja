import {
  CandidateStatus,
  DocumentType,
  DocumentVerificationStatus,
  Prisma,
} from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { EnvValidationError } from "@/lib/env";
import {
  evaluateCandidateProfileWithAi,
  extractCvDocumentWithAi,
  verifyDocumentImage,
} from "@/lib/gemini";
import { prisma } from "@/lib/prisma";
import {
  computeCandidateLocationMatch,
  matchIndonesianRegionFromText,
} from "@/lib/regions";
import { saveApplicantDocument } from "@/lib/storage";

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

const MAX_FILE_SIZE_BYTES = 8 * 1024 * 1024; // 8MB

const DocTypeSchema = z.nativeEnum(DocumentType);

const UPLOAD_ALLOWED_STATUSES = new Set<CandidateStatus>([
  CandidateStatus.PENDING_DOCUMENTS,
  CandidateStatus.DOCUMENTS_FAILED,
  CandidateStatus.VERIFIED,
]);

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;

  const candidate = await prisma.candidate.findUnique({
    where: { magicLinkToken: token },
    include: {
      project: {
        select: {
          id: true,
          title: true,
          category: true,
          location: true,
          description: true,
          provinceId: true,
          regencyId: true,
          requiredDocuments: true,
          placementLocations: {
            select: { provinceId: true, regencyId: true },
          },
        },
      },
    },
  });

  if (!candidate) {
    return NextResponse.json(
      { error: "Tautan pendaftaran tidak ditemukan." },
      { status: 404 }
    );
  }

  if (
    candidate.magicLinkExpiresAt &&
    candidate.magicLinkExpiresAt.getTime() < Date.now()
  ) {
    return NextResponse.json(
      { error: "Tautan pendaftaran sudah kedaluwarsa." },
      { status: 410 }
    );
  }

  if (!UPLOAD_ALLOWED_STATUSES.has(candidate.status)) {
    return NextResponse.json(
      {
        error:
          "Unggah dokumen tidak diizinkan pada tahap pendaftaran Anda saat ini.",
      },
      { status: 400 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Format unggahan harus multipart/form-data." },
      { status: 400 }
    );
  }

  const rawDocType = formData.get("docType");
  const parsedDocType = DocTypeSchema.safeParse(rawDocType);
  if (!parsedDocType.success) {
    return NextResponse.json(
      { error: "Jenis dokumen tidak valid." },
      { status: 400 }
    );
  }
  const docType = parsedDocType.data;

  if (!candidate.project.requiredDocuments.includes(docType)) {
    return NextResponse.json(
      { error: `Dokumen ${docType} tidak termasuk syarat proyek ini.` },
      { status: 400 }
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "File gambar dokumen wajib dilampirkan." },
      { status: 400 }
    );
  }

  const mimeType = file.type.toLowerCase();
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return NextResponse.json(
      {
        error:
          "Format file tidak didukung. Gunakan foto JPG, PNG, atau WEBP.",
      },
      { status: 400 }
    );
  }

  if (file.size <= 0 || file.size > MAX_FILE_SIZE_BYTES) {
    return NextResponse.json(
      { error: "Ukuran file harus antara 1 byte hingga maksimal 8 MB." },
      { status: 400 }
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const stored = await saveApplicantDocument({
    tenantId: candidate.tenantId,
    candidateId: candidate.id,
    documentType: docType,
    buffer,
    mimeType,
  });

  // Upsert pending document record prior to AI Vision check
  const pendingDoc = await prisma.document.upsert({
    where: {
      candidateId_type: {
        candidateId: candidate.id,
        type: docType,
      },
    },
    update: {
      filePath: stored.filePath,
      mimeType,
      fileSize: stored.fileSize,
      verificationStatus: DocumentVerificationStatus.PENDING,
      aiFailureReason: null,
      verifiedAt: null,
    },
    create: {
      candidateId: candidate.id,
      type: docType,
      filePath: stored.filePath,
      mimeType,
      fileSize: stored.fileSize,
      verificationStatus: DocumentVerificationStatus.PENDING,
    },
  });

  try {
    const aiResult = await verifyDocumentImage({
      filePath: stored.filePath,
      mimeType,
      expectedType: docType,
      candidateFullName: candidate.fullName,
    });

    const updatedDoc = await prisma.document.update({
      where: { id: pendingDoc.id },
      data: {
        verificationStatus: aiResult.verified
          ? DocumentVerificationStatus.VERIFIED
          : DocumentVerificationStatus.REJECTED,
        isReadable: aiResult.isReadable,
        detectedType: aiResult.detectedType,
        typeMatches: aiResult.typeMatches,
        expiryDate: aiResult.parsedExpiryDate,
        isExpired: aiResult.isExpired,
        extractedData: aiResult.extractedData as Prisma.InputJsonValue,
        aiFailureReason: aiResult.failureReason,
        aiRawResponse: aiResult as unknown as Prisma.InputJsonValue,
        verifiedAt: aiResult.verified ? new Date() : null,
      },
      select: {
        id: true,
        type: true,
        verificationStatus: true,
        isReadable: true,
        detectedType: true,
        typeMatches: true,
        expiryDate: true,
        isExpired: true,
        extractedData: true,
        aiFailureReason: true,
        verifiedAt: true,
        updatedAt: true,
      },
    });

    // Re-evaluate overall document completeness for this candidate
    const allDocs = await prisma.document.findMany({
      where: { candidateId: candidate.id },
      select: { type: true, verificationStatus: true },
    });

    const docMap = new Map(allDocs.map((d) => [d.type, d.verificationStatus]));
    const required = candidate.project.requiredDocuments;

    const allVerified = required.every(
      (reqType) => docMap.get(reqType) === DocumentVerificationStatus.VERIFIED
    );
    const anyRejected = required.some(
      (reqType) => docMap.get(reqType) === DocumentVerificationStatus.REJECTED
    );

    const nextCandidateStatus = allVerified
      ? CandidateStatus.VERIFIED
      : anyRejected
        ? CandidateStatus.DOCUMENTS_FAILED
        : CandidateStatus.PENDING_DOCUMENTS;

    // Enrich candidate NIK / domicile from verified KTP if available
    const candidateUpdate: Prisma.CandidateUpdateInput = {
      status: nextCandidateStatus,
    };

    if (docType === DocumentType.KTP && aiResult.verified) {
      const nik = aiResult.extractedData.idNumber?.replace(/\D/g, "");
      if (nik && nik.length === 16 && !candidate.nik) {
        candidateUpdate.nik = nik;
      }
      if (aiResult.extractedData.domicile) {
        const matchedKtpRegion = await matchIndonesianRegionFromText(
          aiResult.extractedData.domicile
        );
        if (!candidate.domicile) {
          candidateUpdate.domicile =
            matchedKtpRegion?.locationLabel || aiResult.extractedData.domicile;
        }
        if (matchedKtpRegion) {
          if (!candidate.domicileProvinceId && matchedKtpRegion.provinceId) {
            candidateUpdate.domicileProvince = {
              connect: { id: matchedKtpRegion.provinceId },
            };
          }
          if (!candidate.domicileRegencyId && matchedKtpRegion.regencyId) {
            candidateUpdate.domicileRegency = {
              connect: { id: matchedKtpRegion.regencyId },
            };
          }
          if (!candidate.domicileDistrictId && matchedKtpRegion.districtId) {
            candidateUpdate.domicileDistrict = {
              connect: { id: matchedKtpRegion.districtId },
            };
          }
        }
      }
      if (aiResult.extractedData.fullName && !candidate.fullName) {
        candidateUpdate.fullName = aiResult.extractedData.fullName;
      }
    }

    // Extract structured career/CV metadata when IJAZAH or PAKLARING is verified
    if (
      (docType === DocumentType.PAKLARING || docType === DocumentType.IJAZAH) &&
      aiResult.verified
    ) {
      const cvData = await extractCvDocumentWithAi({
        filePath: stored.filePath,
        mimeType,
        docType,
      });
      if (cvData) {
        candidateUpdate.cvExtractedData = cvData as Prisma.InputJsonValue;
        if (cvData.domicile && !candidate.domicileRegencyId) {
          const cvRegion = await matchIndonesianRegionFromText(cvData.domicile);
          if (cvRegion) {
            if (!candidate.domicile) {
              candidateUpdate.domicile =
                cvRegion.locationLabel || cvData.domicile;
            }
            if (cvRegion.provinceId) {
              candidateUpdate.domicileProvince = {
                connect: { id: cvRegion.provinceId },
              };
            }
            if (cvRegion.regencyId) {
              candidateUpdate.domicileRegency = {
                connect: { id: cvRegion.regencyId },
              };
            }
          }
        }
      }
    }

    // Run AI Candidate Screening & Summary once all required docs are verified
    if (allVerified) {
      const match = computeCandidateLocationMatch(
        {
          domicileProvinceId: candidate.domicileProvinceId,
          domicileRegencyId: candidate.domicileRegencyId,
        },
        {
          provinceId: candidate.project.provinceId,
          regencyId: candidate.project.regencyId,
          placementLocations: candidate.project.placementLocations,
        }
      );
      const aiEval = await evaluateCandidateProfileWithAi({
        candidate: {
          fullName: candidate.fullName ?? candidate.waProfileName,
          domicile: candidate.domicile,
          knockoutAnswers: candidate.knockoutAnswers,
          cvExtractedData: candidate.cvExtractedData,
          verifiedDocTypes: allDocs
            .filter((d) => d.verificationStatus === DocumentVerificationStatus.VERIFIED)
            .map((d) => d.type),
          requiredDocCount: required.length,
          locationMatchLabel: match.label,
        },
        project: {
          title: candidate.project.title,
          category: candidate.project.category,
          location: candidate.project.location,
          description: candidate.project.description,
        },
      });
      candidateUpdate.aiMatchScore = aiEval.matchScore;
      candidateUpdate.aiSummary = aiEval.summary;
      candidateUpdate.aiStrengths = aiEval.strengths;
      candidateUpdate.aiConcerns = aiEval.concerns;
      candidateUpdate.aiEvaluatedAt = new Date();
    }

    await prisma.candidate.update({
      where: { id: candidate.id },
      data: candidateUpdate,
    });

    return NextResponse.json({
      document: updatedDoc,
      candidateStatus: nextCandidateStatus,
      allDocumentsVerified: allVerified,
    });
  } catch (error) {
    if (error instanceof EnvValidationError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }

    const fallbackMsg =
      "Gagal memverifikasi dokumen dengan AI Vision. Silakan coba unggah ulang.";
    await prisma.document.update({
      where: { id: pendingDoc.id },
      data: {
        verificationStatus: DocumentVerificationStatus.REJECTED,
        aiFailureReason: fallbackMsg,
      },
    });

    console.error("Gemini document verification failed:", error);
    return NextResponse.json({ error: fallbackMsg }, { status: 502 });
  }
}
