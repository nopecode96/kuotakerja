import {
  AttendanceStatus,
  CandidateStatus,
  CreditEntryType,
  CreditOrderStatus,
  DocumentType,
  DocumentVerificationStatus,
  MessageDirection,
  Prisma,
  PrismaClient,
  ProjectStatus,
  ReplacementClaimStatus,
  SlotStatus,
  WhatsAppQueueStatus,
} from "@prisma/client";
import { hashPassword } from "../src/lib/password";

const prisma = new PrismaClient();

function wibFutureTime(daysAhead: number, hourWib: number, minuteWib = 0): Date {
  const wibOffsetMs = 7 * 60 * 60 * 1000;
  const wibNow = new Date(Date.now() + wibOffsetMs);
  const targetDayWib = new Date(
    Date.UTC(
      wibNow.getUTCFullYear(),
      wibNow.getUTCMonth(),
      wibNow.getUTCDate() + daysAhead,
      0,
      0,
      0,
      0
    )
  );
  return new Date(
    targetDayWib.getTime() +
      hourWib * 60 * 60 * 1000 +
      minuteWib * 60 * 1000 -
      wibOffsetMs
  );
}

function daysAgo(days: number, hoursOffset = 0): Date {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000 - hoursOffset * 60 * 60 * 1000);
}

function monthsFromNow(months: number): Date {
  const date = new Date();
  date.setMonth(date.getMonth() + months);
  return date;
}

async function applySeedLedgerEntry(input: {
  tenantId: string;
  delta: number;
  type: CreditEntryType;
  description: string;
  idempotencyKey: string;
  projectId?: string;
  candidateId?: string;
  expiresAt?: Date | null;
  createdAt?: Date;
}) {
  const existing = await prisma.creditLedger.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
  });
  if (existing) return existing;

  return prisma.$transaction(async (tx) => {
    const doubleCheck = await tx.creditLedger.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
    });
    if (doubleCheck) return doubleCheck;

    const updatedTenant = await tx.tenant.update({
      where: { id: input.tenantId },
      data: {
        creditBalance: { increment: input.delta },
      },
      select: { creditBalance: true },
    });

    return tx.creditLedger.create({
      data: {
        tenantId: input.tenantId,
        delta: input.delta,
        balanceAfter: updatedTenant.creditBalance,
        type: input.type,
        description: input.description,
        idempotencyKey: input.idempotencyKey,
        projectId: input.projectId ?? null,
        candidateId: input.candidateId ?? null,
        expiresAt: input.expiresAt ?? null,
        ...(input.createdAt ? { createdAt: input.createdAt } : {}),
      },
    });
  });
}

type DemoDocInput = {
  type: DocumentType;
  filePath: string;
  mimeType?: string;
  fileSize?: number;
  status: DocumentVerificationStatus;
  isReadable: boolean;
  detectedType: string;
  typeMatches: boolean;
  expiryDate?: Date | null;
  isExpired?: boolean;
  extractedData: Prisma.InputJsonValue;
  aiFailureReason?: string | null;
};

type DemoMessageInput = {
  direction: MessageDirection;
  body: string;
  deliveryStatus?: string;
  daysAgoOffset?: number;
};

type DemoAuditInput = {
  actor: string;
  action: string;
  fromStatus?: CandidateStatus | null;
  toStatus?: CandidateStatus | null;
  notes: string;
};

type DemoCandidateSeed = {
  key: string;
  projectCode: string;
  waPhone: string;
  waProfileName: string;
  fullName: string;
  nik: string;
  domicileProvinceCode?: string;
  domicileRegencyCode?: string;
  fallbackDomicile: string;
  preferredRegencyCodes?: string[];
  magicLinkToken: string;
  status: CandidateStatus;
  knockoutAnswers: Prisma.InputJsonValue;
  knockoutPassedAt?: Date | null;
  rejectionReason?: string | null;
  inTalentPool?: boolean;
  talentPoolNotes?: string | null;
  shortlistedAt?: Date | null;
  closingDecision?: string | null;
  closingNotes?: string | null;
  closedAt?: Date | null;
  closedBy?: string | null;
  clientDecision?: string | null;
  clientDecisionAt?: Date | null;
  clientDecisionNotes?: string | null;
  aiMatchScore?: number | null;
  aiSummary?: string | null;
  aiStrengths?: string[];
  aiConcerns?: string[];
  aiEvaluatedAt?: Date | null;
  cvExtractedData?: Prisma.InputJsonValue;
  pdpConsentAt?: Date | null;
  waConfirmationSentAt?: Date | null;
  documents: DemoDocInput[];
  bookedSlot?: {
    startTime: Date;
    endTime: Date;
    locationOrLink: string;
    interviewerName: string;
    status: SlotStatus;
    attendanceStatus: AttendanceStatus;
    qrCheckinToken: string;
    reminder24hSentAt?: Date | null;
    checkedInAt?: Date | null;
    checkinNotes?: string | null;
  };
  messages: DemoMessageInput[];
  auditLogs: DemoAuditInput[];
};

async function main() {
  const threeMonthsFromNow = monthsFromNow(3);
  const seedPassword = process.env.SEED_TENANT_PASSWORD || "MitraKarya2026!";
  const passwordHash = hashPassword(seedPassword);

  // Load Kemendagri region IDs if already seeded (gracefully optional)
  const [provinces, regencies] = await Promise.all([
    prisma.province.findMany({
      where: { code: { in: ["31", "32", "35", "36"] } },
      select: { id: true, code: true, name: true },
    }),
    prisma.regency.findMany({
      where: {
        code: {
          in: [
            "31.74",
            "31.75",
            "32.04",
            "32.16",
            "32.73",
            "32.75",
            "32.77",
            "35.78",
            "36.71",
          ],
        },
      },
      include: { province: { select: { id: true, code: true, name: true } } },
    }),
  ]);

  const provinceByCode = new Map(provinces.map((p) => [p.code, p]));
  const regencyByCode = new Map(regencies.map((r) => [r.code, r]));

  const provJabar = provinceByCode.get("32");
  const regKotaBandung = regencyByCode.get("32.73");

  // -------------------------------------------------------------------------
  // 1. Seed Demo Tenant (PT Mitra Karya Outsourcing)
  // -------------------------------------------------------------------------
  const existingTenant = await prisma.tenant.findUnique({
    where: { waPhoneNumberId: "mock-phone-001" },
    select: { id: true },
  });

  const tenant = await prisma.tenant.upsert({
    where: { waPhoneNumberId: "mock-phone-001" },
    update: {
      name: "PT Mitra Karya Outsourcing",
      email: "ops@mitrakarya.id",
      passwordHash,
      waDisplayNumber: "6281234567890",
      headquartersLabel:
        regKotaBandung && provJabar
          ? `${regKotaBandung.name}, ${provJabar.name}`
          : "Kota Bandung, Jawa Barat",
      ...(provJabar ? { provinceId: provJabar.id } : {}),
      ...(regKotaBandung ? { regencyId: regKotaBandung.id } : {}),
      lowCreditThreshold: 25,
      pdpRetentionDays: 365,
      dedupWindowDays: 30,
    },
    create: {
      name: "PT Mitra Karya Outsourcing",
      slug: "mitra-karya",
      email: "ops@mitrakarya.id",
      passwordHash,
      waPhoneNumberId: "mock-phone-001",
      waDisplayNumber: "6281234567890",
      creditBalance: existingTenant ? undefined : 0,
      headquartersLabel:
        regKotaBandung && provJabar
          ? `${regKotaBandung.name}, ${provJabar.name}`
          : "Kota Bandung, Jawa Barat",
      ...(provJabar ? { provinceId: provJabar.id } : {}),
      ...(regKotaBandung ? { regencyId: regKotaBandung.id } : {}),
      lowCreditThreshold: 25,
      pdpRetentionDays: 365,
      dedupWindowDays: 30,
    },
  });

  // Initial PAYG 100 top-up (kept compatible with verify-e2e.ts idempotencyKey)
  const initialLedger = await prisma.creditLedger.findUnique({
    where: { idempotencyKey: "seed:initial-topup:mitra-karya" },
  });
  if (!initialLedger) {
    // If existing VPS tenant already had creditBalance = 100 with initialLedger, this branch won't run.
    // On fresh DB (creditBalance started at 0), this brings balance cleanly to 100.
    await applySeedLedgerEntry({
      tenantId: tenant.id,
      delta: 100,
      type: CreditEntryType.TOP_UP,
      description: "Initial PAYG credit package (100 screening credits)",
      idempotencyKey: "seed:initial-topup:mitra-karya",
      expiresAt: threeMonthsFromNow,
      createdAt: daysAgo(14),
    });
  }

  // Additional realistic CreditOrder + PRO_1500 top-up so Billing page looks complete
  await prisma.creditOrder.upsert({
    where: { externalRef: "demo:order:mitra-karya:pro1500" },
    update: {},
    create: {
      tenantId: tenant.id,
      planCode: "PRO_1500",
      creditAmount: 1500,
      amountIdr: 3000000,
      status: CreditOrderStatus.PAID,
      externalRef: "demo:order:mitra-karya:pro1500",
      paidAt: daysAgo(7),
      expiresAt: monthsFromNow(12),
      metadata: {
        channel: "VA_BCA",
        invoiceNo: "INV-KK-2026-0042",
        demoSeeded: true,
      },
      createdAt: daysAgo(7),
    },
  });

  await applySeedLedgerEntry({
    tenantId: tenant.id,
    delta: 1500,
    type: CreditEntryType.TOP_UP,
    description: "Pembelian Paket Growth Agency (PRO_1500 · INV-KK-2026-0042)",
    idempotencyKey: "seed:demo-topup:pro1500:mitra-karya",
    expiresAt: monthsFromNow(12),
    createdAt: daysAgo(7),
  });

  await prisma.creditOrder.upsert({
    where: { externalRef: "demo:order:mitra-karya:payg500-pending" },
    update: {},
    create: {
      tenantId: tenant.id,
      planCode: "PAYG_500",
      creditAmount: 500,
      amountIdr: 1250000,
      status: CreditOrderStatus.PENDING,
      externalRef: "demo:order:mitra-karya:payg500-pending",
      paymentUrl: "https://checkout.kuotakerja.com/demo/payg500",
      expiresAt: wibFutureTime(1, 23, 59),
      metadata: {
        channel: "QRIS",
        invoiceNo: "INV-KK-2026-0059",
        demoSeeded: true,
      },
      createdAt: daysAgo(0, 3),
    },
  });

  // -------------------------------------------------------------------------
  // 2. Seed 4 Realistic Outsourcing Projects
  // -------------------------------------------------------------------------
  const projectDefinitions = [
    {
      code: "#SATPAM-BDG",
      title: "Satpam Gedung & Area Komersial - Bandung",
      category: "Keamanan / Satpam",
      clientName: "PT Graha Sentosa",
      provinceCode: "32",
      regencyCode: "32.73",
      fallbackLocation: "Kota Bandung, Jawa Barat",
      placementRegencyCodes: ["32.73", "32.04", "32.77"],
      description:
        "Rekrutmen massal tenaga keamanan (Satpam) bersertifikat Gada Pratama untuk penempatan area gedung & komersial Bandung Raya.",
      status: ProjectStatus.ACTIVE,
      requiredDocuments: [
        DocumentType.KTP,
        DocumentType.SKCK,
        DocumentType.SERTIFIKAT,
      ],
      knockoutQuestions: [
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
      ],
      replacementGuaranteeDays: 30,
      availableSlots: [
        {
          daysAhead: 1,
          startHour: 9,
          startMin: 0,
          endHour: 10,
          endMin: 0,
          locationOrLink: "Kantor Cabang Bandung - Jl. Asia Afrika No. 88",
          interviewerName: "Budi Santoso (HR Ops)",
        },
        {
          daysAhead: 1,
          startHour: 10,
          startMin: 30,
          endHour: 11,
          endMin: 30,
          locationOrLink: "Kantor Cabang Bandung - Jl. Asia Afrika No. 88",
          interviewerName: "Budi Santoso (HR Ops)",
        },
        {
          daysAhead: 1,
          startHour: 13,
          startMin: 30,
          endHour: 14,
          endMin: 30,
          locationOrLink: "Kantor Cabang Bandung - Jl. Asia Afrika No. 88",
          interviewerName: "Rina Wijaya (Korlap)",
        },
      ],
    },
    {
      code: "#DRIVER-JKT",
      title: "Driver Kurir Box & Logistik Jabodetabek",
      category: "Driver & Logistik",
      clientName: "PT Nusantara Logistik Express",
      provinceCode: "31",
      regencyCode: "31.74",
      fallbackLocation: "Kota Jakarta Selatan, DKI Jakarta",
      placementRegencyCodes: ["31.74", "31.75", "36.71", "32.75"],
      description:
        "Kebutuhan driver armada Engkel & Blind Van untuk distribusi hub Jakarta Selatan, Cakung, Bekasi, dan Tangerang.",
      status: ProjectStatus.ACTIVE,
      requiredDocuments: [
        DocumentType.KTP,
        DocumentType.SIM,
        DocumentType.SKCK,
      ],
      knockoutQuestions: [
        {
          id: "q_sim_aktif",
          question: "Apakah Anda memiliki SIM A / SIM B1 aktif (tidak mati)?",
          type: "YES_NO",
          expectedAnswer: "YA",
          failReason: "Wajib memiliki SIM A atau B1 yang masih berlaku.",
        },
        {
          id: "q_jabodetabek",
          question: "Apakah Anda bersedia pengiriman area Jabodetabek & shift pagi?",
          type: "YES_NO",
          expectedAnswer: "YA",
          failReason: "Kandidat wajib bersedia rute distribusi Jabodetabek.",
        },
      ],
      replacementGuaranteeDays: 30,
      availableSlots: [
        {
          daysAhead: 1,
          startHour: 10,
          startMin: 0,
          endHour: 11,
          endMin: 0,
          locationOrLink: "Pool Logistik Cilandak - Jl. TB Simatupang No. 19",
          interviewerName: "Hendra Kusuma (Fleet Ops)",
        },
        {
          daysAhead: 2,
          startHour: 13,
          startMin: 0,
          endHour: 14,
          endMin: 0,
          locationOrLink: "Pool Logistik Cilandak - Jl. TB Simatupang No. 19",
          interviewerName: "Hendra Kusuma (Fleet Ops)",
        },
        {
          daysAhead: 2,
          startHour: 15,
          startMin: 0,
          endHour: 16,
          endMin: 0,
          locationOrLink: "Google Meet (Link dikirim otomatis via WA)",
          interviewerName: "Sari Marlina (Recruiter)",
        },
      ],
    },
    {
      code: "#OP-CKR",
      title: "Operator Produksi & QC Line - Cikarang",
      category: "Operator Produksi",
      clientName: "PT Astra Elektronika Manufaktur",
      provinceCode: "32",
      regencyCode: "32.16",
      fallbackLocation: "Kabupaten Bekasi, Jawa Barat",
      placementRegencyCodes: ["32.16", "32.75"],
      description:
        "Rekrutmen operator lini perakitan & inspeksi kualitas untuk kawasan industri Jababeka / MM2100 Cikarang.",
      status: ProjectStatus.ACTIVE,
      requiredDocuments: [
        DocumentType.KTP,
        DocumentType.IJAZAH,
        DocumentType.SURAT_SEHAT,
      ],
      knockoutQuestions: [
        {
          id: "q_pendidikan",
          question: "Apakah pendidikan terakhir Anda minimal SMA/SMK sederajat?",
          type: "YES_NO",
          expectedAnswer: "YA",
          failReason: "Minimal lulusan SMA/SMK sederajat.",
        },
        {
          id: "q_shift",
          question: "Apakah Anda bersedia bekerja dengan sistem 3 shift?",
          type: "YES_NO",
          expectedAnswer: "YA",
          failReason: "Posisi operator pabrik membutuhkan kesediaan 3 shift.",
        },
      ],
      replacementGuaranteeDays: 45,
      availableSlots: [
        {
          daysAhead: 1,
          startHour: 9,
          startMin: 30,
          endHour: 10,
          endMin: 30,
          locationOrLink: "Kantor Rekrutmen Cikarang - Ruko Jababeka Blok C12",
          interviewerName: "Nadia Putri (Plant HR)",
        },
        {
          daysAhead: 2,
          startHour: 11,
          startMin: 0,
          endHour: 12,
          endMin: 0,
          locationOrLink: "Kantor Rekrutmen Cikarang - Ruko Jababeka Blok C12",
          interviewerName: "Nadia Putri (Plant HR)",
        },
      ],
    },
    {
      code: "#CLEAN-SBY",
      title: "Cleaning Service & Steward Mall - Surabaya",
      category: "Cleaning Service & Facility",
      clientName: "Manajemen Gedung Tunjungan",
      provinceCode: "35",
      regencyCode: "35.78",
      fallbackLocation: "Kota Surabaya, Jawa Timur",
      placementRegencyCodes: ["35.78"],
      description:
        "Petugas kebersihan gedung komersial dan area foodcourt Surabaya Pusat (penempatan batch berikutnya).",
      status: ProjectStatus.PAUSED,
      requiredDocuments: [
        DocumentType.KTP,
        DocumentType.SKCK,
        DocumentType.PAS_FOTO,
      ],
      knockoutQuestions: [
        {
          id: "q_pengalaman",
          question: "Apakah Anda bersedia bekerja di akhir pekan / hari libur?",
          type: "YES_NO",
          expectedAnswer: "YA",
          failReason: "Operasional mal membutuhkan jadwal rotasi akhir pekan.",
        },
      ],
      replacementGuaranteeDays: 30,
      availableSlots: [
        {
          daysAhead: 4,
          startHour: 10,
          startMin: 0,
          endHour: 11,
          endMin: 0,
          locationOrLink: "Kantor Cabang Surabaya - Jl. Basuki Rahmat No. 45",
          interviewerName: "Wahyu Pratama (Area Spv)",
        },
      ],
    },
  ];

  const projectsByCode = new Map<
    string,
    Awaited<ReturnType<typeof prisma.project.upsert>>
  >();

  for (const def of projectDefinitions) {
    const prov = provinceByCode.get(def.provinceCode);
    const reg = regencyByCode.get(def.regencyCode);
    const resolvedLocation =
      prov && reg ? `${reg.name}, ${prov.name}` : def.fallbackLocation;

    const project = await prisma.project.upsert({
      where: {
        tenantId_code: {
          tenantId: tenant.id,
          code: def.code,
        },
      },
      update: {
        title: def.title,
        category: def.category,
        clientName: def.clientName,
        location: resolvedLocation,
        ...(prov ? { provinceId: prov.id } : {}),
        ...(reg ? { regencyId: reg.id } : {}),
        description: def.description,
        status: def.status,
        requiredDocuments: def.requiredDocuments,
        knockoutQuestions: def.knockoutQuestions,
        replacementGuaranteeDays: def.replacementGuaranteeDays,
      },
      create: {
        tenantId: tenant.id,
        code: def.code,
        title: def.title,
        category: def.category,
        clientName: def.clientName,
        location: resolvedLocation,
        ...(prov ? { provinceId: prov.id } : {}),
        ...(reg ? { regencyId: reg.id } : {}),
        description: def.description,
        status: def.status,
        requiredDocuments: def.requiredDocuments,
        knockoutQuestions: def.knockoutQuestions,
        replacementGuaranteeDays: def.replacementGuaranteeDays,
      },
    });

    projectsByCode.set(def.code, project);

    // Seed ProjectPlacementLocation entries idempotently when regions exist
    const existingPlacementsCount = await prisma.projectPlacementLocation.count({
      where: { projectId: project.id },
    });
    if (existingPlacementsCount === 0) {
      const placementData = def.placementRegencyCodes
        .map((code) => regencyByCode.get(code))
        .filter((r): r is NonNullable<typeof r> => Boolean(r))
        .map((r) => ({
          projectId: project.id,
          provinceId: r.province.id,
          regencyId: r.id,
          label: `${r.name}, ${r.province.name}`,
        }));
      if (placementData.length > 0) {
        await prisma.projectPlacementLocation.createMany({ data: placementData });
      }
    }

    // Seed AVAILABLE interview slots if project currently has none
    const availableCount = await prisma.interviewSlot.count({
      where: { projectId: project.id, status: SlotStatus.AVAILABLE },
    });
    if (availableCount === 0) {
      await prisma.interviewSlot.createMany({
        data: def.availableSlots.map((s) => ({
          projectId: project.id,
          startTime: wibFutureTime(s.daysAhead, s.startHour, s.startMin),
          endTime: wibFutureTime(s.daysAhead, s.endHour, s.endMin),
          locationOrLink: s.locationOrLink,
          interviewerName: s.interviewerName,
          status: SlotStatus.AVAILABLE,
        })),
      });
    }
  }

  // -------------------------------------------------------------------------
  // 3. Seed 12 Realistic E2E Candidates (Unique demo phones, safe from verify-e2e)
  // -------------------------------------------------------------------------
  const futureExpiry = monthsFromNow(10);
  const expiredDate = daysAgo(45);

  const demoCandidates: DemoCandidateSeed[] = [
    // #SATPAM-BDG (6 candidates covering HIRED -> KNOCKOUT_FAILED)
    {
      key: "satpam-01-ahmad",
      projectCode: "#SATPAM-BDG",
      waPhone: "6281280001001",
      waProfileName: "Ahmad Fauzan",
      fullName: "Ahmad Fauzan",
      nik: "3273121805950002",
      domicileProvinceCode: "32",
      domicileRegencyCode: "32.73",
      fallbackDomicile: "Kota Bandung, Jawa Barat",
      preferredRegencyCodes: ["32.73", "32.04"],
      magicLinkToken: "demo_satpam_ahmad_fauzan",
      status: CandidateStatus.HIRED,
      knockoutAnswers: { q_gada_pratama: "YA", q_tinggi_badan: 175 },
      knockoutPassedAt: daysAgo(5, 2),
      inTalentPool: false,
      shortlistedAt: daysAgo(4),
      closingDecision: "HIRED",
      closingNotes: "Penempatan Pos Lobby Utama PT Graha Sentosa mulai Senin.",
      closedAt: daysAgo(2),
      closedBy: "Manajer Operasional PT Graha Sentosa",
      clientDecision: "APPROVED",
      clientDecisionAt: daysAgo(3),
      clientDecisionNotes: "Pengalaman 4 tahun pengamanan gedung bertingkat sangat sesuai.",
      aiMatchScore: 95,
      aiSummary:
        "Kandidat sangat cocok untuk Satpam Gedung Bandung. KTP, SKCK, dan sertifikat Gada Pratama Polda Jabar terverifikasi aktif; pengalaman 4 tahun komandan regu.",
      aiStrengths: [
        "Gada Pratama aktif Polda Jabar",
        "Tinggi badan 175 cm memenuhi syarat (min. 168 cm)",
        "Domisili Kota Bandung dekat lokasi proyek",
      ],
      aiConcerns: [],
      aiEvaluatedAt: daysAgo(5),
      cvExtractedData: {
        experienceYears: 4,
        lastRole: "Danru Satpam Gedung Perkantoran",
        skills: ["Patroli", "CCTV Monitoring", "Access Control", "P3K"],
      },
      pdpConsentAt: daysAgo(5, 3),
      waConfirmationSentAt: daysAgo(4, 5),
      documents: [
        {
          type: DocumentType.KTP,
          filePath: "demo/ahmad-ktp.webp",
          status: DocumentVerificationStatus.VERIFIED,
          isReadable: true,
          detectedType: "KTP",
          typeMatches: true,
          extractedData: {
            fullName: "AHMAD FAUZAN",
            idNumber: "3273121805950002",
            domicile: "Kota Bandung, Jawa Barat",
          },
        },
        {
          type: DocumentType.SKCK,
          filePath: "demo/ahmad-skck.webp",
          status: DocumentVerificationStatus.VERIFIED,
          isReadable: true,
          detectedType: "SKCK",
          typeMatches: true,
          expiryDate: futureExpiry,
          isExpired: false,
          extractedData: {
            fullName: "AHMAD FAUZAN",
            issuingAuthority: "Polrestabes Bandung",
          },
        },
        {
          type: DocumentType.SERTIFIKAT,
          filePath: "demo/ahmad-gada.webp",
          status: DocumentVerificationStatus.VERIFIED,
          isReadable: true,
          detectedType: "SERTIFIKAT",
          typeMatches: true,
          extractedData: {
            fullName: "AHMAD FAUZAN",
            classOrGrade: "Gada Pratama",
            issuingAuthority: "Polda Jawa Barat",
          },
        },
      ],
      bookedSlot: {
        startTime: daysAgo(3, 2),
        endTime: daysAgo(3, 1),
        locationOrLink: "Kantor Cabang Bandung - Jl. Asia Afrika No. 88",
        interviewerName: "Budi Santoso (HR Ops)",
        status: SlotStatus.COMPLETED,
        attendanceStatus: AttendanceStatus.ATTENDED,
        qrCheckinToken: "demo_qr_ahmad_satpam",
        reminder24hSentAt: daysAgo(4),
        checkedInAt: daysAgo(3, 2),
        checkinNotes: "Hadir tepat waktu membawa berkas fisik asli.",
      },
      messages: [
        {
          direction: MessageDirection.INBOUND,
          body: "Halo, saya ingin melamar lowongan #SATPAM-BDG",
          daysAgoOffset: 5,
        },
        {
          direction: MessageDirection.OUTBOUND,
          body: "Terima kasih Ahmad Fauzan! Lengkapi screening & upload KTP/SKCK/Gada Pratama via link: https://jobs.kuotakerja.com/apply/demo_satpam_ahmad_fauzan",
          deliveryStatus: "DELIVERED",
          daysAgoOffset: 5,
        },
        {
          direction: MessageDirection.OUTBOUND,
          body: "Jadwal interview Anda di Kantor Cabang Bandung telah terkunci. Tunjukkan QR Check-in saat hadir.",
          deliveryStatus: "DELIVERED",
          daysAgoOffset: 4,
        },
      ],
      auditLogs: [
        {
          actor: "SYSTEM",
          action: "DOCUMENTS_VERIFIED",
          fromStatus: CandidateStatus.PENDING_DOCUMENTS,
          toStatus: CandidateStatus.VERIFIED,
          notes: "Seluruh 3 dokumen wajib lolos verifikasi AI Vision.",
        },
        {
          actor: "ops@mitrakarya.id",
          action: "SHORTLISTED",
          fromStatus: CandidateStatus.INTERVIEW_SCHEDULED,
          toStatus: CandidateStatus.SHORTLISTED,
          notes: "Dikurasi ke shortlist klien PT Graha Sentosa.",
        },
        {
          actor: "Client Portal (PT Graha Sentosa)",
          action: "CLOSING_DECISION",
          fromStatus: CandidateStatus.SHORTLISTED,
          toStatus: CandidateStatus.HIRED,
          notes: "Klien menyetujui penempatan (HIRED).",
        },
      ],
    },
    {
      key: "satpam-02-dedi",
      projectCode: "#SATPAM-BDG",
      waPhone: "6281280001002",
      waProfileName: "Dedi Kurniawan",
      fullName: "Dedi Kurniawan",
      nik: "3204092108940005",
      domicileProvinceCode: "32",
      domicileRegencyCode: "32.04",
      fallbackDomicile: "Kabupaten Bandung, Jawa Barat",
      preferredRegencyCodes: ["32.73", "32.04"],
      magicLinkToken: "demo_satpam_dedi_kurniawan",
      status: CandidateStatus.SHORTLISTED,
      knockoutAnswers: { q_gada_pratama: "YA", q_tinggi_badan: 172 },
      knockoutPassedAt: daysAgo(2),
      inTalentPool: true,
      talentPoolNotes: "Siap ditempatkan di area Bandung Timur / Kota Bandung.",
      shortlistedAt: daysAgo(1),
      clientDecision: "APPROVED",
      clientDecisionAt: daysAgo(0, 6),
      clientDecisionNotes: "Disetujui klien untuk tahap finalisasi kontrak.",
      aiMatchScore: 91,
      aiSummary:
        "Kandidat memenuhi seluruh syarat mutlak #SATPAM-BDG. Dokumen KTP, SKCK, dan Gada Pratama valid; berdomisili di Kabupaten Bandung.",
      aiStrengths: [
        "Gada Pratama terverifikasi",
        "Tinggi badan 172 cm",
        "Konfirmasi hadir wawancara besok",
      ],
      aiConcerns: [],
      aiEvaluatedAt: daysAgo(2),
      pdpConsentAt: daysAgo(2),
      waConfirmationSentAt: daysAgo(1),
      documents: [
        {
          type: DocumentType.KTP,
          filePath: "demo/dedi-ktp.webp",
          status: DocumentVerificationStatus.VERIFIED,
          isReadable: true,
          detectedType: "KTP",
          typeMatches: true,
          extractedData: {
            fullName: "DEDI KURNIAWAN",
            idNumber: "3204092108940005",
            domicile: "Kabupaten Bandung, Jawa Barat",
          },
        },
        {
          type: DocumentType.SKCK,
          filePath: "demo/dedi-skck.webp",
          status: DocumentVerificationStatus.VERIFIED,
          isReadable: true,
          detectedType: "SKCK",
          typeMatches: true,
          expiryDate: futureExpiry,
          isExpired: false,
          extractedData: {
            fullName: "DEDI KURNIAWAN",
            issuingAuthority: "Polresta Bandung",
          },
        },
        {
          type: DocumentType.SERTIFIKAT,
          filePath: "demo/dedi-gada.webp",
          status: DocumentVerificationStatus.VERIFIED,
          isReadable: true,
          detectedType: "SERTIFIKAT",
          typeMatches: true,
          extractedData: {
            fullName: "DEDI KURNIAWAN",
            classOrGrade: "Gada Pratama",
            issuingAuthority: "Polda Jawa Barat",
          },
        },
      ],
      bookedSlot: {
        startTime: wibFutureTime(1, 15, 0),
        endTime: wibFutureTime(1, 16, 0),
        locationOrLink: "Kantor Cabang Bandung - Jl. Asia Afrika No. 88",
        interviewerName: "Budi Santoso (HR Ops)",
        status: SlotStatus.BOOKED,
        attendanceStatus: AttendanceStatus.CONFIRMED,
        qrCheckinToken: "demo_qr_dedi_satpam",
        reminder24hSentAt: daysAgo(0, 2),
      },
      messages: [
        {
          direction: MessageDirection.INBOUND,
          body: "Selamat pagi pak, daftar #SATPAM-BDG",
          daysAgoOffset: 2,
        },
        {
          direction: MessageDirection.OUTBOUND,
          body: "Halo Dedi Kurniawan, silakan selesaikan verifikasi & pilih jadwal interview di: https://jobs.kuotakerja.com/apply/demo_satpam_dedi_kurniawan",
          deliveryStatus: "DELIVERED",
          daysAgoOffset: 2,
        },
      ],
      auditLogs: [
        {
          actor: "ops@mitrakarya.id",
          action: "SHORTLISTED",
          fromStatus: CandidateStatus.INTERVIEW_SCHEDULED,
          toStatus: CandidateStatus.SHORTLISTED,
          notes: "Masuk shortlist klien gelombang 1.",
        },
      ],
    },
    {
      key: "satpam-03-rizky",
      projectCode: "#SATPAM-BDG",
      waPhone: "6281280001003",
      waProfileName: "Rizky Ramadhan",
      fullName: "Rizky Ramadhan",
      nik: "3277021403970008",
      domicileProvinceCode: "32",
      domicileRegencyCode: "32.77",
      fallbackDomicile: "Kota Cimahi, Jawa Barat",
      preferredRegencyCodes: ["32.73", "32.77"],
      magicLinkToken: "demo_satpam_rizky_ramadhan",
      status: CandidateStatus.INTERVIEW_SCHEDULED,
      knockoutAnswers: { q_gada_pratama: "YA", q_tinggi_badan: 170 },
      knockoutPassedAt: daysAgo(1),
      inTalentPool: true,
      shortlistedAt: daysAgo(0, 5),
      aiMatchScore: 87,
      aiSummary:
        "Seluruh dokumen #SATPAM-BDG lengkap dan valid. Slot wawancara besok telah dikunci (menunggu konfirmasi kehadiran & QR Check-in).",
      aiStrengths: [
        "Dokumen KTP, SKCK, Gada Pratama lengkap",
        "Domisili Kota Cimahi (komuter dekat ke Bandung)",
      ],
      aiConcerns: ["Belum menekan tombol konfirmasi kehadiran WA/H-24j"],
      aiEvaluatedAt: daysAgo(1),
      pdpConsentAt: daysAgo(1),
      waConfirmationSentAt: daysAgo(1),
      documents: [
        {
          type: DocumentType.KTP,
          filePath: "demo/rizky-ktp.webp",
          status: DocumentVerificationStatus.VERIFIED,
          isReadable: true,
          detectedType: "KTP",
          typeMatches: true,
          extractedData: {
            fullName: "RIZKY RAMADHAN",
            idNumber: "3277021403970008",
            domicile: "Kota Cimahi, Jawa Barat",
          },
        },
        {
          type: DocumentType.SKCK,
          filePath: "demo/rizky-skck.webp",
          status: DocumentVerificationStatus.VERIFIED,
          isReadable: true,
          detectedType: "SKCK",
          typeMatches: true,
          expiryDate: futureExpiry,
          isExpired: false,
          extractedData: {
            fullName: "RIZKY RAMADHAN",
            issuingAuthority: "Polres Cimahi",
          },
        },
        {
          type: DocumentType.SERTIFIKAT,
          filePath: "demo/rizky-gada.webp",
          status: DocumentVerificationStatus.VERIFIED,
          isReadable: true,
          detectedType: "SERTIFIKAT",
          typeMatches: true,
          extractedData: {
            fullName: "RIZKY RAMADHAN",
            classOrGrade: "Gada Pratama",
            issuingAuthority: "Polda Jawa Barat",
          },
        },
      ],
      bookedSlot: {
        startTime: wibFutureTime(1, 16, 15),
        endTime: wibFutureTime(1, 17, 15),
        locationOrLink: "Kantor Cabang Bandung - Jl. Asia Afrika No. 88",
        interviewerName: "Rina Wijaya (Korlap)",
        status: SlotStatus.BOOKED,
        attendanceStatus: AttendanceStatus.PENDING,
        qrCheckinToken: "demo_qr_rizky_satpam",
      },
      messages: [
        {
          direction: MessageDirection.INBOUND,
          body: "Info loker #SATPAM-BDG masih ada?",
          daysAgoOffset: 1,
        },
        {
          direction: MessageDirection.OUTBOUND,
          body: "Masih terbuka Rizky Ramadhan! Klik link berikut untuk daftar: https://jobs.kuotakerja.com/apply/demo_satpam_rizky_ramadhan",
          deliveryStatus: "DELIVERED",
          daysAgoOffset: 1,
        },
      ],
      auditLogs: [
        {
          actor: "SYSTEM",
          action: "SLOT_BOOKED",
          fromStatus: CandidateStatus.VERIFIED,
          toStatus: CandidateStatus.INTERVIEW_SCHEDULED,
          notes: "Mengunci jadwal wawancara besok sore.",
        },
      ],
    },
    {
      key: "satpam-04-agus",
      projectCode: "#SATPAM-BDG",
      waPhone: "6281280001004",
      waProfileName: "Agus Setiawan",
      fullName: "Agus Setiawan",
      nik: "3273051109920003",
      domicileProvinceCode: "32",
      domicileRegencyCode: "32.73",
      fallbackDomicile: "Kota Bandung, Jawa Barat",
      preferredRegencyCodes: ["32.73"],
      magicLinkToken: "demo_satpam_agus_setiawan",
      status: CandidateStatus.VERIFIED,
      knockoutAnswers: { q_gada_pratama: "YA", q_tinggi_badan: 169 },
      knockoutPassedAt: daysAgo(1),
      inTalentPool: true,
      talentPoolNotes: "Dokumen lengkap, siap pilih slot atau masuk cadangan.",
      aiMatchScore: 84,
      aiSummary:
        "Seluruh dokumen wajib terverifikasi AI Vision. Pelamar belum memilih jadwal wawancara di Magic Link.",
      aiStrengths: ["KTP Bandung sesuai penempatan", "SKCK & Gada Pratama aktif"],
      aiConcerns: ["Belum melakukan booking slot wawancara"],
      aiEvaluatedAt: daysAgo(1),
      pdpConsentAt: daysAgo(1),
      documents: [
        {
          type: DocumentType.KTP,
          filePath: "demo/agus-ktp.webp",
          status: DocumentVerificationStatus.VERIFIED,
          isReadable: true,
          detectedType: "KTP",
          typeMatches: true,
          extractedData: {
            fullName: "AGUS SETIAWAN",
            idNumber: "3273051109920003",
            domicile: "Kota Bandung, Jawa Barat",
          },
        },
        {
          type: DocumentType.SKCK,
          filePath: "demo/agus-skck.webp",
          status: DocumentVerificationStatus.VERIFIED,
          isReadable: true,
          detectedType: "SKCK",
          typeMatches: true,
          expiryDate: futureExpiry,
          isExpired: false,
          extractedData: {
            fullName: "AGUS SETIAWAN",
            issuingAuthority: "Polrestabes Bandung",
          },
        },
        {
          type: DocumentType.SERTIFIKAT,
          filePath: "demo/agus-gada.webp",
          status: DocumentVerificationStatus.VERIFIED,
          isReadable: true,
          detectedType: "SERTIFIKAT",
          typeMatches: true,
          extractedData: {
            fullName: "AGUS SETIAWAN",
            classOrGrade: "Gada Pratama",
          },
        },
      ],
      messages: [
        {
          direction: MessageDirection.INBOUND,
          body: "Saya mau melamar #SATPAM-BDG",
          daysAgoOffset: 1,
        },
        {
          direction: MessageDirection.OUTBOUND,
          body: "Silakan lanjutkan pendaftaran di: https://jobs.kuotakerja.com/apply/demo_satpam_agus_setiawan",
          deliveryStatus: "SENT",
          daysAgoOffset: 1,
        },
      ],
      auditLogs: [],
    },
    {
      key: "satpam-05-hendra",
      projectCode: "#SATPAM-BDG",
      waPhone: "6281280001005",
      waProfileName: "Hendra Wijaya",
      fullName: "Hendra Wijaya",
      nik: "3273190201910007",
      domicileProvinceCode: "32",
      domicileRegencyCode: "32.73",
      fallbackDomicile: "Kota Bandung, Jawa Barat",
      magicLinkToken: "demo_satpam_hendra_wijaya",
      status: CandidateStatus.DOCUMENTS_FAILED,
      knockoutAnswers: { q_gada_pratama: "YA", q_tinggi_badan: 171 },
      knockoutPassedAt: daysAgo(1),
      rejectionReason: "SKCK sudah melewati masa berlaku (kedaluwarsa). Pelamar diminta mengunggah SKCK terbaru.",
      aiMatchScore: 52,
      aiSummary:
        "KTP valid, namun SKCK ditolak AI Vision karena tanggal masa berlaku sudah lewat. Menunggu unggah ulang pelamar.",
      aiStrengths: ["KTP Kota Bandung terbaca jelas"],
      aiConcerns: ["SKCK kedaluwarsa perlu pembaruan"],
      aiEvaluatedAt: daysAgo(1),
      pdpConsentAt: daysAgo(1),
      documents: [
        {
          type: DocumentType.KTP,
          filePath: "demo/hendra-ktp.webp",
          status: DocumentVerificationStatus.VERIFIED,
          isReadable: true,
          detectedType: "KTP",
          typeMatches: true,
          extractedData: {
            fullName: "HENDRA WIJAYA",
            idNumber: "3273190201910007",
          },
        },
        {
          type: DocumentType.SKCK,
          filePath: "demo/hendra-skck-old.webp",
          status: DocumentVerificationStatus.REJECTED,
          isReadable: true,
          detectedType: "SKCK",
          typeMatches: true,
          expiryDate: expiredDate,
          isExpired: true,
          extractedData: {
            fullName: "HENDRA WIJAYA",
            issuingAuthority: "Polrestabes Bandung",
          },
          aiFailureReason:
            "Masa berlaku SKCK telah habis. Mohon unggah foto SKCK yang masih berlaku.",
        },
      ],
      messages: [
        {
          direction: MessageDirection.INBOUND,
          body: "Daftar #SATPAM-BDG pak",
          daysAgoOffset: 1,
        },
      ],
      auditLogs: [],
    },
    {
      key: "satpam-06-fajar",
      projectCode: "#SATPAM-BDG",
      waPhone: "6281280001006",
      waProfileName: "Fajar Nugroho",
      fullName: "Fajar Nugroho",
      nik: "3273021909980001",
      domicileProvinceCode: "32",
      domicileRegencyCode: "32.73",
      fallbackDomicile: "Kota Bandung, Jawa Barat",
      magicLinkToken: "demo_satpam_fajar_nugroho",
      status: CandidateStatus.KNOCKOUT_FAILED,
      knockoutAnswers: { q_gada_pratama: "TIDAK", q_tinggi_badan: 164 },
      rejectionReason: "Posisi ini mewajibkan sertifikat Gada Pratama.",
      pdpConsentAt: daysAgo(2),
      documents: [],
      messages: [
        {
          direction: MessageDirection.INBOUND,
          body: "Mau lamar #SATPAM-BDG",
          daysAgoOffset: 2,
        },
      ],
      auditLogs: [],
    },

    // #DRIVER-JKT (3 candidates, including 1 HIRED with an OPEN ReplacementClaim + 1 WARM_POOL)
    {
      key: "driver-01-slamet",
      projectCode: "#DRIVER-JKT",
      waPhone: "6281280002001",
      waProfileName: "Slamet Riyadi",
      fullName: "Slamet Riyadi",
      nik: "3174051204900004",
      domicileProvinceCode: "31",
      domicileRegencyCode: "31.74",
      fallbackDomicile: "Kota Jakarta Selatan, DKI Jakarta",
      preferredRegencyCodes: ["31.74", "36.71"],
      magicLinkToken: "demo_driver_slamet_riyadi",
      status: CandidateStatus.HIRED,
      knockoutAnswers: { q_sim_aktif: "YA", q_jabodetabek: "YA" },
      knockoutPassedAt: daysAgo(8),
      shortlistedAt: daysAgo(7),
      closingDecision: "HIRED",
      closingNotes: "Onboarding armada box hub Cilandak.",
      closedAt: daysAgo(5),
      closedBy: "Fleet Manager PT Nusantara Logistik",
      clientDecision: "APPROVED",
      clientDecisionAt: daysAgo(6),
      aiMatchScore: 92,
      aiSummary:
        "Memiliki SIM B1 aktif dan pengalaman 5 tahun armada engkel Jabodetabek. KTP, SIM, dan SKCK valid.",
      aiStrengths: ["SIM B1 aktif", "Rute Jabodetabek dikuasai"],
      aiConcerns: [],
      aiEvaluatedAt: daysAgo(7),
      pdpConsentAt: daysAgo(8),
      waConfirmationSentAt: daysAgo(7),
      documents: [
        {
          type: DocumentType.KTP,
          filePath: "demo/slamet-ktp.webp",
          status: DocumentVerificationStatus.VERIFIED,
          isReadable: true,
          detectedType: "KTP",
          typeMatches: true,
          extractedData: {
            fullName: "SLAMET RIYADI",
            idNumber: "3174051204900004",
          },
        },
        {
          type: DocumentType.SIM,
          filePath: "demo/slamet-sim.webp",
          status: DocumentVerificationStatus.VERIFIED,
          isReadable: true,
          detectedType: "SIM",
          typeMatches: true,
          expiryDate: futureExpiry,
          isExpired: false,
          extractedData: {
            fullName: "SLAMET RIYADI",
            classOrGrade: "SIM B1",
          },
        },
        {
          type: DocumentType.SKCK,
          filePath: "demo/slamet-skck.webp",
          status: DocumentVerificationStatus.VERIFIED,
          isReadable: true,
          detectedType: "SKCK",
          typeMatches: true,
          expiryDate: futureExpiry,
          isExpired: false,
          extractedData: {
            fullName: "SLAMET RIYADI",
            issuingAuthority: "Polres Metro Jakarta Selatan",
          },
        },
      ],
      bookedSlot: {
        startTime: daysAgo(6, 2),
        endTime: daysAgo(6, 1),
        locationOrLink: "Pool Logistik Cilandak - Jl. TB Simatupang No. 19",
        interviewerName: "Hendra Kusuma (Fleet Ops)",
        status: SlotStatus.COMPLETED,
        attendanceStatus: AttendanceStatus.ATTENDED,
        qrCheckinToken: "demo_qr_slamet_driver",
        checkedInAt: daysAgo(6, 2),
      },
      messages: [
        {
          direction: MessageDirection.INBOUND,
          body: "Lamar driver #DRIVER-JKT",
          daysAgoOffset: 8,
        },
      ],
      auditLogs: [],
    },
    {
      key: "driver-02-andi",
      projectCode: "#DRIVER-JKT",
      waPhone: "6281280002002",
      waProfileName: "Andi Saputra",
      fullName: "Andi Saputra",
      nik: "3671082407930006",
      domicileProvinceCode: "36",
      domicileRegencyCode: "36.71",
      fallbackDomicile: "Kota Tangerang, Banten",
      preferredRegencyCodes: ["31.74", "36.71", "32.75"],
      magicLinkToken: "demo_driver_andi_saputra",
      status: CandidateStatus.WARM_POOL,
      knockoutAnswers: { q_sim_aktif: "YA", q_jabodetabek: "YA" },
      knockoutPassedAt: daysAgo(3),
      inTalentPool: true,
      talentPoolNotes:
        "Cadangan utama pengganti driver Jabodetabek. SIM A/B1 aktif, domisili Kota Tangerang.",
      aiMatchScore: 89,
      aiSummary:
        "Driver berpengalaman kurir ekspedisi 3 tahun dengan SIM B1 & SKCK valid. Siap langsung dihubungi untuk penempatan atau garansi penggantian.",
      aiStrengths: [
        "SIM B1 aktif & SKCK valid",
        "Bersedia penempatan Jakarta Selatan & Tangerang",
      ],
      aiConcerns: [],
      aiEvaluatedAt: daysAgo(3),
      pdpConsentAt: daysAgo(3),
      documents: [
        {
          type: DocumentType.KTP,
          filePath: "demo/andi-ktp.webp",
          status: DocumentVerificationStatus.VERIFIED,
          isReadable: true,
          detectedType: "KTP",
          typeMatches: true,
          extractedData: {
            fullName: "ANDI SAPUTRA",
            idNumber: "3671082407930006",
          },
        },
        {
          type: DocumentType.SIM,
          filePath: "demo/andi-sim.webp",
          status: DocumentVerificationStatus.VERIFIED,
          isReadable: true,
          detectedType: "SIM",
          typeMatches: true,
          expiryDate: futureExpiry,
          isExpired: false,
          extractedData: {
            fullName: "ANDI SAPUTRA",
            classOrGrade: "SIM B1",
          },
        },
        {
          type: DocumentType.SKCK,
          filePath: "demo/andi-skck.webp",
          status: DocumentVerificationStatus.VERIFIED,
          isReadable: true,
          detectedType: "SKCK",
          typeMatches: true,
          expiryDate: futureExpiry,
          isExpired: false,
          extractedData: {
            fullName: "ANDI SAPUTRA",
            issuingAuthority: "Polres Metro Tangerang Kota",
          },
        },
      ],
      messages: [
        {
          direction: MessageDirection.INBOUND,
          body: "Halo min, mau daftar #DRIVER-JKT",
          daysAgoOffset: 3,
        },
      ],
      auditLogs: [],
    },
    {
      key: "driver-03-rama",
      projectCode: "#DRIVER-JKT",
      waPhone: "6281280002003",
      waProfileName: "Rama Hidayat",
      fullName: "Rama Hidayat",
      nik: "3175041010950009",
      domicileProvinceCode: "31",
      domicileRegencyCode: "31.75",
      fallbackDomicile: "Kota Jakarta Timur, DKI Jakarta",
      preferredRegencyCodes: ["31.74", "31.75"],
      magicLinkToken: "demo_driver_rama_hidayat",
      status: CandidateStatus.INTERVIEW_SCHEDULED,
      knockoutAnswers: { q_sim_aktif: "YA", q_jabodetabek: "YA" },
      knockoutPassedAt: daysAgo(1),
      shortlistedAt: daysAgo(0, 4),
      aiMatchScore: 85,
      aiSummary:
        "KTP, SIM A, dan SKCK aktif. Jadwal wawancara besok di Pool Cilandak sudah dikonfirmasi.",
      aiStrengths: ["SIM A aktif", "Berdomisili di Jakarta Timur"],
      aiConcerns: [],
      aiEvaluatedAt: daysAgo(1),
      pdpConsentAt: daysAgo(1),
      waConfirmationSentAt: daysAgo(1),
      documents: [
        {
          type: DocumentType.KTP,
          filePath: "demo/rama-ktp.webp",
          status: DocumentVerificationStatus.VERIFIED,
          isReadable: true,
          detectedType: "KTP",
          typeMatches: true,
          extractedData: {
            fullName: "RAMA HIDAYAT",
            idNumber: "3175041010950009",
          },
        },
        {
          type: DocumentType.SIM,
          filePath: "demo/rama-sim.webp",
          status: DocumentVerificationStatus.VERIFIED,
          isReadable: true,
          detectedType: "SIM",
          typeMatches: true,
          expiryDate: futureExpiry,
          isExpired: false,
          extractedData: {
            fullName: "RAMA HIDAYAT",
            classOrGrade: "SIM A",
          },
        },
        {
          type: DocumentType.SKCK,
          filePath: "demo/rama-skck.webp",
          status: DocumentVerificationStatus.VERIFIED,
          isReadable: true,
          detectedType: "SKCK",
          typeMatches: true,
          expiryDate: futureExpiry,
          isExpired: false,
          extractedData: {
            fullName: "RAMA HIDAYAT",
            issuingAuthority: "Polres Metro Jakarta Timur",
          },
        },
      ],
      bookedSlot: {
        startTime: wibFutureTime(1, 14, 0),
        endTime: wibFutureTime(1, 15, 0),
        locationOrLink: "Pool Logistik Cilandak - Jl. TB Simatupang No. 19",
        interviewerName: "Hendra Kusuma (Fleet Ops)",
        status: SlotStatus.BOOKED,
        attendanceStatus: AttendanceStatus.CONFIRMED,
        qrCheckinToken: "demo_qr_rama_driver",
      },
      messages: [
        {
          direction: MessageDirection.INBOUND,
          body: "Siap lamar #DRIVER-JKT",
          daysAgoOffset: 1,
        },
      ],
      auditLogs: [],
    },

    // #OP-CKR (3 candidates)
    {
      key: "op-01-siti",
      projectCode: "#OP-CKR",
      waPhone: "6281280003001",
      waProfileName: "Siti Aminah",
      fullName: "Siti Aminah",
      nik: "3216075506990002",
      domicileProvinceCode: "32",
      domicileRegencyCode: "32.16",
      fallbackDomicile: "Kabupaten Bekasi, Jawa Barat",
      preferredRegencyCodes: ["32.16", "32.75"],
      magicLinkToken: "demo_op_siti_aminah",
      status: CandidateStatus.WARM_POOL,
      knockoutAnswers: { q_pendidikan: "YA", q_shift: "YA" },
      knockoutPassedAt: daysAgo(3),
      inTalentPool: true,
      talentPoolNotes:
        "Eks Operator Assembly & QC di kawasan MM2100 selama 2 tahun. Siap 3 shift.",
      aiMatchScore: 90,
      aiSummary:
        "Lulusan SMK Teknik Elektronika dengan pengalaman QC manufaktur 2 tahun. Seluruh dokumen KTP, Ijazah, dan Surat Sehat valid.",
      aiStrengths: [
        "Domisili Kabupaten Bekasi dekat kawasan industri",
        "Ijazah SMK & Surat Sehat valid",
      ],
      aiConcerns: [],
      aiEvaluatedAt: daysAgo(3),
      pdpConsentAt: daysAgo(3),
      documents: [
        {
          type: DocumentType.KTP,
          filePath: "demo/siti-ktp.webp",
          status: DocumentVerificationStatus.VERIFIED,
          isReadable: true,
          detectedType: "KTP",
          typeMatches: true,
          extractedData: {
            fullName: "SITI AMINAH",
            idNumber: "3216075506990002",
          },
        },
        {
          type: DocumentType.IJAZAH,
          filePath: "demo/siti-ijazah.webp",
          status: DocumentVerificationStatus.VERIFIED,
          isReadable: true,
          detectedType: "IJAZAH",
          typeMatches: true,
          extractedData: {
            fullName: "SITI AMINAH",
            classOrGrade: "SMK Teknik Elektronika",
          },
        },
        {
          type: DocumentType.SURAT_SEHAT,
          filePath: "demo/siti-sehat.webp",
          status: DocumentVerificationStatus.VERIFIED,
          isReadable: true,
          detectedType: "SURAT_SEHAT",
          typeMatches: true,
          expiryDate: futureExpiry,
          isExpired: false,
          extractedData: {
            fullName: "SITI AMINAH",
            issuingAuthority: "Klinik Cikarang Medika",
          },
        },
      ],
      messages: [
        {
          direction: MessageDirection.INBOUND,
          body: "Melamar operator #OP-CKR",
          daysAgoOffset: 3,
        },
      ],
      auditLogs: [],
    },
    {
      key: "op-02-dewi",
      projectCode: "#OP-CKR",
      waPhone: "6281280003002",
      waProfileName: "Dewi Lestari",
      fullName: "Dewi Lestari",
      nik: "3275036108980003",
      domicileProvinceCode: "32",
      domicileRegencyCode: "32.75",
      fallbackDomicile: "Kota Bekasi, Jawa Barat",
      preferredRegencyCodes: ["32.16", "32.75"],
      magicLinkToken: "demo_op_dewi_lestari",
      status: CandidateStatus.SHORTLISTED,
      knockoutAnswers: { q_pendidikan: "YA", q_shift: "YA" },
      knockoutPassedAt: daysAgo(2),
      shortlistedAt: daysAgo(1),
      aiMatchScore: 88,
      aiSummary:
        "Kandidat operator produksi siap 3 shift dengan dokumen lengkap dan domisili Bekasi.",
      aiStrengths: ["Ijazah SMK & Surat Sehat valid", "Bersedia 3 shift"],
      aiConcerns: [],
      aiEvaluatedAt: daysAgo(2),
      pdpConsentAt: daysAgo(2),
      documents: [
        {
          type: DocumentType.KTP,
          filePath: "demo/dewi-ktp.webp",
          status: DocumentVerificationStatus.VERIFIED,
          isReadable: true,
          detectedType: "KTP",
          typeMatches: true,
          extractedData: {
            fullName: "DEWI LESTARI",
            idNumber: "3275036108980003",
          },
        },
        {
          type: DocumentType.IJAZAH,
          filePath: "demo/dewi-ijazah.webp",
          status: DocumentVerificationStatus.VERIFIED,
          isReadable: true,
          detectedType: "IJAZAH",
          typeMatches: true,
          extractedData: {
            fullName: "DEWI LESTARI",
            classOrGrade: "SMA IPA",
          },
        },
        {
          type: DocumentType.SURAT_SEHAT,
          filePath: "demo/dewi-sehat.webp",
          status: DocumentVerificationStatus.VERIFIED,
          isReadable: true,
          detectedType: "SURAT_SEHAT",
          typeMatches: true,
          expiryDate: futureExpiry,
          isExpired: false,
          extractedData: {
            fullName: "DEWI LESTARI",
            issuingAuthority: "RS Mitra Keluarga Bekasi",
          },
        },
      ],
      messages: [
        {
          direction: MessageDirection.INBOUND,
          body: "Daftar #OP-CKR",
          daysAgoOffset: 2,
        },
      ],
      auditLogs: [],
    },
    {
      key: "op-03-eko",
      projectCode: "#OP-CKR",
      waPhone: "6281280003003",
      waProfileName: "Eko Prasetyo",
      fullName: "Eko Prasetyo",
      nik: "3216020504000001",
      domicileProvinceCode: "32",
      domicileRegencyCode: "32.16",
      fallbackDomicile: "Kabupaten Bekasi, Jawa Barat",
      preferredRegencyCodes: ["32.16"],
      magicLinkToken: "demo_op_eko_prasetyo",
      status: CandidateStatus.PENDING_DOCUMENTS,
      knockoutAnswers: { q_pendidikan: "YA", q_shift: "YA" },
      knockoutPassedAt: daysAgo(0, 4),
      pdpConsentAt: daysAgo(0, 4),
      documents: [],
      messages: [
        {
          direction: MessageDirection.INBOUND,
          body: "Info loker cikarang #OP-CKR",
          daysAgoOffset: 0,
        },
        {
          direction: MessageDirection.OUTBOUND,
          body: "Halo Eko Prasetyo! Silakan upload KTP, Ijazah, dan Surat Sehat melalui: https://jobs.kuotakerja.com/apply/demo_op_eko_prasetyo",
          deliveryStatus: "SENT",
          daysAgoOffset: 0,
        },
      ],
      auditLogs: [],
    },
  ];

  const candidateByKey = new Map<string, { id: string; projectId: string }>();

  for (const item of demoCandidates) {
    const project = projectsByCode.get(item.projectCode);
    if (!project) continue;

    const domProv = item.domicileProvinceCode
      ? provinceByCode.get(item.domicileProvinceCode)
      : undefined;
    const domReg = item.domicileRegencyCode
      ? regencyByCode.get(item.domicileRegencyCode)
      : undefined;
    const resolvedDomicile =
      domProv && domReg
        ? `${domReg.name}, ${domProv.name}`
        : item.fallbackDomicile;

    const candidate = await prisma.candidate.upsert({
      where: {
        projectId_waPhone: {
          projectId: project.id,
          waPhone: item.waPhone,
        },
      },
      update: {
        fullName: item.fullName,
        waProfileName: item.waProfileName,
        nik: item.nik,
        domicile: resolvedDomicile,
        ...(domProv ? { domicileProvinceId: domProv.id } : {}),
        ...(domReg ? { domicileRegencyId: domReg.id } : {}),
      },
      create: {
        tenantId: tenant.id,
        projectId: project.id,
        waPhone: item.waPhone,
        waProfileName: item.waProfileName,
        fullName: item.fullName,
        nik: item.nik,
        domicile: resolvedDomicile,
        ...(domProv ? { domicileProvinceId: domProv.id } : {}),
        ...(domReg ? { domicileRegencyId: domReg.id } : {}),
        magicLinkToken: item.magicLinkToken,
        magicLinkExpiresAt: monthsFromNow(1),
        status: item.status,
        knockoutAnswers: item.knockoutAnswers,
        knockoutPassedAt: item.knockoutPassedAt ?? null,
        rejectionReason: item.rejectionReason ?? null,
        inTalentPool: item.inTalentPool ?? false,
        talentPoolNotes: item.talentPoolNotes ?? null,
        shortlistedAt: item.shortlistedAt ?? null,
        closingDecision: item.closingDecision ?? null,
        closingNotes: item.closingNotes ?? null,
        closedAt: item.closedAt ?? null,
        closedBy: item.closedBy ?? null,
        clientDecision: item.clientDecision ?? null,
        clientDecisionAt: item.clientDecisionAt ?? null,
        clientDecisionNotes: item.clientDecisionNotes ?? null,
        aiMatchScore: item.aiMatchScore ?? null,
        aiSummary: item.aiSummary ?? null,
        aiStrengths: item.aiStrengths ?? [],
        aiConcerns: item.aiConcerns ?? [],
        aiEvaluatedAt: item.aiEvaluatedAt ?? null,
        ...(item.cvExtractedData ? { cvExtractedData: item.cvExtractedData } : {}),
        pdpConsentAt: item.pdpConsentAt ?? null,
        pdpConsentVersion: item.pdpConsentAt ? "UU-PDP-v1.0" : null,
        pdpRetentionUntil: item.pdpConsentAt ? monthsFromNow(12) : null,
        waConfirmationSentAt: item.waConfirmationSentAt ?? null,
      },
    });

    candidateByKey.set(item.key, { id: candidate.id, projectId: project.id });

    // 1 screening credit deduction per demo applicant (idempotent)
    await applySeedLedgerEntry({
      tenantId: tenant.id,
      delta: -1,
      type: CreditEntryType.SCREENING_DEDUCTION,
      description: `Intake WA ${item.projectCode} - ${item.fullName} (${item.waPhone})`,
      idempotencyKey: `seed:screen:${item.key}`,
      projectId: project.id,
      candidateId: candidate.id,
      createdAt: daysAgo(1),
    });

    // Preferred locations
    const existingPrefCount = await prisma.candidatePreferredLocation.count({
      where: { candidateId: candidate.id },
    });
    if (existingPrefCount === 0 && item.preferredRegencyCodes?.length) {
      const prefRows = item.preferredRegencyCodes
        .map((code) => regencyByCode.get(code))
        .filter((r): r is NonNullable<typeof r> => Boolean(r))
        .map((r) => ({
          candidateId: candidate.id,
          provinceId: r.province.id,
          regencyId: r.id,
          label: `${r.name}, ${r.province.name}`,
        }));
      if (prefRows.length > 0) {
        await prisma.candidatePreferredLocation.createMany({ data: prefRows });
      }
    }

    // Documents (idempotent by @@unique([candidateId, type]))
    for (const doc of item.documents) {
      await prisma.document.upsert({
        where: {
          candidateId_type: {
            candidateId: candidate.id,
            type: doc.type,
          },
        },
        update: {},
        create: {
          candidateId: candidate.id,
          type: doc.type,
          filePath: doc.filePath,
          mimeType: doc.mimeType ?? "image/webp",
          fileSize: doc.fileSize ?? 245760,
          verificationStatus: doc.status,
          isReadable: doc.isReadable,
          detectedType: doc.detectedType,
          typeMatches: doc.typeMatches,
          expiryDate: doc.expiryDate ?? null,
          isExpired: doc.isExpired ?? false,
          extractedData: doc.extractedData,
          aiFailureReason: doc.aiFailureReason ?? null,
          verifiedAt:
            doc.status === DocumentVerificationStatus.VERIFIED
              ? new Date()
              : null,
        },
      });
    }

    // Booked InterviewSlot (idempotent via candidateId / qrCheckinToken)
    if (item.bookedSlot) {
      const existingSlot = await prisma.interviewSlot.findUnique({
        where: { candidateId: candidate.id },
      });
      if (!existingSlot) {
        await prisma.interviewSlot.upsert({
          where: { qrCheckinToken: item.bookedSlot.qrCheckinToken },
          update: {},
          create: {
            projectId: project.id,
            candidateId: candidate.id,
            startTime: item.bookedSlot.startTime,
            endTime: item.bookedSlot.endTime,
            locationOrLink: item.bookedSlot.locationOrLink,
            interviewerName: item.bookedSlot.interviewerName,
            status: item.bookedSlot.status,
            bookedAt: daysAgo(2),
            attendanceStatus: item.bookedSlot.attendanceStatus,
            attendanceUpdatedAt:
              item.bookedSlot.attendanceStatus !== AttendanceStatus.PENDING
                ? daysAgo(1)
                : null,
            attendanceConfirmedAt:
              item.bookedSlot.attendanceStatus === AttendanceStatus.CONFIRMED ||
              item.bookedSlot.attendanceStatus === AttendanceStatus.ATTENDED
                ? daysAgo(1)
                : null,
            qrCheckinToken: item.bookedSlot.qrCheckinToken,
            reminder24hSentAt: item.bookedSlot.reminder24hSentAt ?? null,
            checkedInAt: item.bookedSlot.checkedInAt ?? null,
            checkinNotes: item.bookedSlot.checkinNotes ?? null,
          },
        });
      }
    }

    // WhatsApp messages (only create if none exist for this candidate)
    const existingMsgCount = await prisma.whatsAppMessage.count({
      where: { candidateId: candidate.id },
    });
    if (existingMsgCount === 0 && item.messages.length > 0) {
      await prisma.whatsAppMessage.createMany({
        data: item.messages.map((m, idx) => ({
          tenantId: tenant.id,
          candidateId: candidate.id,
          direction: m.direction,
          waPhone: item.waPhone,
          waMessageId: `demo_${item.key}_msg_${idx + 1}`,
          deliveryStatus: m.deliveryStatus ?? "DELIVERED",
          body: m.body,
          metadata: { mocked: true, demoSeeded: true },
          createdAt: daysAgo(m.daysAgoOffset ?? 1, idx),
        })),
      });
    }

    // Audit logs (only create if none exist for this candidate)
    const existingAuditCount = await prisma.candidateAuditLog.count({
      where: { candidateId: candidate.id },
    });
    if (existingAuditCount === 0 && item.auditLogs.length > 0) {
      await prisma.candidateAuditLog.createMany({
        data: item.auditLogs.map((log, idx) => ({
          tenantId: tenant.id,
          candidateId: candidate.id,
          actor: log.actor,
          action: log.action,
          fromStatus: log.fromStatus ?? null,
          toStatus: log.toStatus ?? null,
          notes: log.notes,
          metadata: { demoSeeded: true },
          createdAt: daysAgo(Math.max(0, 3 - idx)),
        })),
      });
    }
  }

  // -------------------------------------------------------------------------
  // 4. Seed 1 Open Replacement Guarantee Claim & WhatsApp Queue Samples
  // -------------------------------------------------------------------------
  const slametRef = candidateByKey.get("driver-01-slamet");
  if (slametRef) {
    const existingClaimCount = await prisma.replacementClaim.count({
      where: { originalCandidateId: slametRef.id },
    });
    if (existingClaimCount === 0) {
      await prisma.replacementClaim.create({
        data: {
          tenantId: tenant.id,
          projectId: slametRef.projectId,
          originalCandidateId: slametRef.id,
          reason:
            "Kandidat mengundurkan diri di minggu pertama karena alasan keluarga (masuk masa garansi penggantian 30 hari).",
          guaranteeExpiresAt: wibFutureTime(25, 23, 59),
          status: ReplacementClaimStatus.OPEN,
          freeCreditGranted: true,
        },
      });
    }
  }

  // Sample REFUND entry for a cancelled batch adjustment
  await applySeedLedgerEntry({
    tenantId: tenant.id,
    delta: 1,
    type: CreditEntryType.REFUND,
    description: "Refund kuota garansi penggantian kandidat #DRIVER-JKT",
    idempotencyKey: "seed:demo-refund:driver-replacement",
    projectId: projectsByCode.get("#DRIVER-JKT")?.id,
    createdAt: daysAgo(0, 2),
  });

  // Sample WhatsAppDispatchQueue rows (DELIVERED + QUEUED)
  const existingQueueCount = await prisma.whatsAppDispatchQueue.count({
    where: { tenantId: tenant.id },
  });
  if (existingQueueCount === 0) {
    const driverProj = projectsByCode.get("#DRIVER-JKT");
    const satpamProj = projectsByCode.get("#SATPAM-BDG");
    const andiRef = candidateByKey.get("driver-02-andi");
    const sitiRef = candidateByKey.get("op-01-siti");

    await prisma.whatsAppDispatchQueue.createMany({
      data: [
        {
          tenantId: tenant.id,
          projectId: driverProj?.id ?? null,
          candidateId: andiRef?.id ?? null,
          toPhone: "6281280002002",
          body: "Halo Andi Saputra, PT Mitra Karya Outsourcing mengundang Anda untuk peluang Driver Logistik #DRIVER-JKT penempatan Jakarta Selatan/Tangerang.",
          campaignTag: "talent-pool-reinvite",
          status: WhatsAppQueueStatus.DELIVERED,
          attempts: 1,
          sentAt: daysAgo(0, 5),
          deliveredAt: daysAgo(0, 5),
          waMessageId: "demo_queue_msg_1",
        },
        {
          tenantId: tenant.id,
          projectId: satpamProj?.id ?? null,
          candidateId: sitiRef?.id ?? null,
          toPhone: "6281280003001",
          body: "Halo Siti Aminah, tersedia gelombang baru Operator Produksi di kawasan industri Cikarang. Balas pesan ini jika siap dijadwalkan.",
          campaignTag: "talent-pool-reinvite",
          status: WhatsAppQueueStatus.QUEUED,
          attempts: 0,
          scheduledFor: wibFutureTime(0, 10, 0),
        },
      ],
    });
  }

  const finalTenant = await prisma.tenant.findUnique({
    where: { id: tenant.id },
    select: { creditBalance: true },
  });

  console.log("Seed completed:", {
    tenantId: tenant.id,
    slug: tenant.slug,
    creditBalance: finalTenant?.creditBalance,
    projects: Array.from(projectsByCode.keys()),
    candidatesSeeded: candidateByKey.size,
    satpamShortlistToken: projectsByCode.get("#SATPAM-BDG")?.shortlistToken,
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
