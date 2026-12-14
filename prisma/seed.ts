import {
  PrismaClient,
  DocumentType,
  CreditEntryType,
  ProjectStatus,
} from "@prisma/client";
import { hashPassword } from "../src/lib/password";

const prisma = new PrismaClient();

async function main() {
  const threeMonthsFromNow = new Date();
  threeMonthsFromNow.setMonth(threeMonthsFromNow.getMonth() + 3);

  const seedPassword = process.env.SEED_TENANT_PASSWORD || "MitraKarya2026!";
  const passwordHash = hashPassword(seedPassword);

  // 1. Seed Demo Tenant (idempotent)
  const tenant = await prisma.tenant.upsert({
    where: { waPhoneNumberId: "mock-phone-001" },
    update: {
      name: "PT Mitra Karya Outsourcing",
      email: "ops@mitrakarya.id",
      passwordHash,
      waDisplayNumber: "6281234567890",
    },
    create: {
      name: "PT Mitra Karya Outsourcing",
      slug: "mitra-karya",
      email: "ops@mitrakarya.id",
      passwordHash,
      waPhoneNumberId: "mock-phone-001",
      waDisplayNumber: "6281234567890",
      creditBalance: 100,
    },
  });

  // Initial PAYG TOP_UP entry in CreditLedger
  await prisma.creditLedger.upsert({
    where: { idempotencyKey: "seed:initial-topup:mitra-karya" },
    update: {},
    create: {
      tenantId: tenant.id,
      delta: 100,
      balanceAfter: 100,
      type: CreditEntryType.TOP_UP,
      description: "Initial PAYG credit package (100 screening credits)",
      idempotencyKey: "seed:initial-topup:mitra-karya",
      expiresAt: threeMonthsFromNow,
    },
  });

  // 2. Seed Active Project (#SATPAM-BDG)
  const knockoutQuestions = [
    {
      id: "q_gada_pratama",
      question: "Apakah Anda memiliki sertifikat pelatihan Satpam Gada Pratama?",
      type: "YES_NO",
      expectedAnswer: "YA",
      failReason: "Posisi ini mewajibkan sertifikat Gada Pratama.",
    },
    {
      id: "q_tinggi_badan",
      question: "Berapa tinggi badan Anda saat ini (dalam cm)?",
      type: "MIN_NUMBER",
      expectedAnswer: 168,
      failReason: "Minimal tinggi badan untuk penempatan ini adalah 168 cm.",
    },
  ];

  const jawaBarat = await prisma.province.findUnique({ where: { code: "32" } });
  const kotaBandung = await prisma.regency.findUnique({
    where: { code: "32.73" },
  });
  const resolvedLocation =
    jawaBarat && kotaBandung
      ? `${kotaBandung.name}, ${jawaBarat.name}`
      : "Bandung";

  const project = await prisma.project.upsert({
    where: {
      tenantId_code: {
        tenantId: tenant.id,
        code: "#SATPAM-BDG",
      },
    },
    update: {
      title: "Satpam Gedung & Area Komersial - Bandung",
      category: "Keamanan / Satpam",
      clientName: "PT Graha Sentosa",
      location: resolvedLocation,
      ...(jawaBarat ? { provinceId: jawaBarat.id } : {}),
      ...(kotaBandung ? { regencyId: kotaBandung.id } : {}),
      status: ProjectStatus.ACTIVE,
      requiredDocuments: [
        DocumentType.KTP,
        DocumentType.SKCK,
        DocumentType.SERTIFIKAT,
      ],
      knockoutQuestions,
    },
    create: {
      tenantId: tenant.id,
      code: "#SATPAM-BDG",
      title: "Satpam Gedung & Area Komersial - Bandung",
      category: "Keamanan / Satpam",
      clientName: "PT Graha Sentosa",
      location: resolvedLocation,
      ...(jawaBarat ? { provinceId: jawaBarat.id } : {}),
      ...(kotaBandung ? { regencyId: kotaBandung.id } : {}),
      description:
        "Rekrutmen massal tenaga keamanan (Satpam) bersertifikat Gada Pratama untuk penempatan area gedung & komersial Bandung.",
      status: ProjectStatus.ACTIVE,
      requiredDocuments: [
        DocumentType.KTP,
        DocumentType.SKCK,
        DocumentType.SERTIFIKAT,
      ],
      knockoutQuestions,
    },
  });

  // 3. Seed 3 AVAILABLE InterviewSlots scheduled for tomorrow (idempotent)
  const existingSlotsCount = await prisma.interviewSlot.count({
    where: { projectId: project.id },
  });

  if (existingSlotsCount === 0) {
    const now = new Date();
    const wibOffsetMs = 7 * 60 * 60 * 1000;
    const wibNow = new Date(now.getTime() + wibOffsetMs);
    const tomorrowWib = new Date(
      Date.UTC(
        wibNow.getUTCFullYear(),
        wibNow.getUTCMonth(),
        wibNow.getUTCDate() + 1,
        0,
        0,
        0,
        0
      )
    );

    const makeSlotTime = (hourWib: number, minuteWib: number) =>
      new Date(
        tomorrowWib.getTime() +
          hourWib * 60 * 60 * 1000 +
          minuteWib * 60 * 1000 -
          wibOffsetMs
      );

    await prisma.interviewSlot.createMany({
      data: [
        {
          projectId: project.id,
          startTime: makeSlotTime(9, 0),
          endTime: makeSlotTime(10, 0),
          locationOrLink: "Kantor Cabang Bandung - Jl. Asia Afrika No. 88",
          interviewerName: "Budi Santoso (HR Ops)",
        },
        {
          projectId: project.id,
          startTime: makeSlotTime(10, 30),
          endTime: makeSlotTime(11, 30),
          locationOrLink: "Kantor Cabang Bandung - Jl. Asia Afrika No. 88",
          interviewerName: "Budi Santoso (HR Ops)",
        },
        {
          projectId: project.id,
          startTime: makeSlotTime(13, 30),
          endTime: makeSlotTime(14, 30),
          locationOrLink: "Kantor Cabang Bandung - Jl. Asia Afrika No. 88",
          interviewerName: "Rina Wijaya (Korlap)",
        },
      ],
    });
  }

  console.log("Seed completed:", {
    tenantId: tenant.id,
    slug: tenant.slug,
    projectCode: project.code,
    shortlistToken: project.shortlistToken,
  });
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
