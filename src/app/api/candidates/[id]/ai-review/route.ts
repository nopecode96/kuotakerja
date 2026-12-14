import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedTenant } from "@/lib/auth";
import { evaluateCandidateProfileWithAi } from "@/lib/gemini";
import { prisma } from "@/lib/prisma";
import {
  computeCandidateLocationMatch,
  formatStandardLocationLabel,
} from "@/lib/regions";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const tenant = await getAuthenticatedTenant();
  if (!tenant) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const candidate = await prisma.candidate.findFirst({
    where: { id, tenantId: tenant.id },
    include: {
      project: {
        include: {
          placementLocations: {
            select: { provinceId: true, regencyId: true },
          },
        },
      },
      documents: {
        where: { verificationStatus: "VERIFIED" },
        select: { type: true },
      },
      domicileProvince: { select: { name: true } },
      domicileRegency: { select: { name: true } },
      preferredLocations: { select: { provinceId: true, regencyId: true } },
    },
  });

  if (!candidate) {
    return NextResponse.json(
      { error: "Kandidat tidak ditemukan." },
      { status: 404 }
    );
  }

  const match = computeCandidateLocationMatch(
    {
      domicileProvinceId: candidate.domicileProvinceId,
      domicileRegencyId: candidate.domicileRegencyId,
      preferredLocations: candidate.preferredLocations,
    },
    {
      provinceId: candidate.project.provinceId,
      regencyId: candidate.project.regencyId,
      placementLocations: candidate.project.placementLocations,
    }
  );

  const domicileDisplay =
    formatStandardLocationLabel({
      regencyName: candidate.domicileRegency?.name,
      provinceName: candidate.domicileProvince?.name,
    }) || candidate.domicile;

  const aiEval = await evaluateCandidateProfileWithAi({
    candidate: {
      fullName: candidate.fullName ?? candidate.waProfileName,
      domicile: domicileDisplay,
      knockoutAnswers: candidate.knockoutAnswers,
      cvExtractedData: candidate.cvExtractedData,
      verifiedDocTypes: candidate.documents.map((d) => d.type),
      requiredDocCount: candidate.project.requiredDocuments.length,
      locationMatchLabel: match.label,
    },
    project: {
      title: candidate.project.title,
      category: candidate.project.category,
      location: candidate.project.location,
      description: candidate.project.description,
    },
  });

  const now = new Date();
  const updated = await prisma.candidate.update({
    where: { id: candidate.id },
    data: {
      aiMatchScore: aiEval.matchScore,
      aiSummary: aiEval.summary,
      aiStrengths: aiEval.strengths,
      aiConcerns: aiEval.concerns,
      aiEvaluatedAt: now,
    },
    select: {
      id: true,
      aiMatchScore: true,
      aiSummary: true,
      aiStrengths: true,
      aiConcerns: true,
      aiEvaluatedAt: true,
    },
  });

  return NextResponse.json({
    ok: true,
    usedFallback: aiEval.usedFallback,
    evaluation: updated,
  });
}
