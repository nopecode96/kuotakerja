import assert from "node:assert/strict";
import {
  CandidateStatus,
  CreditEntryType,
  DocumentType,
  DocumentVerificationStatus,
  PrismaClient,
  SlotStatus,
} from "@prisma/client";
import { hashPassword } from "../src/lib/password";

const prisma = new PrismaClient();
const BASE_URL = process.env.E2E_BASE_URL || "http://localhost:3010";
const TENANT_EMAIL = "ops@mitrakarya.id";
const TENANT_PASSWORD = process.env.SEED_TENANT_PASSWORD || "MitraKarya2026!";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";

function extractSessionCookie(res: Response): string {
  const setCookie = res.headers.get("set-cookie");
  assert.ok(setCookie, "Expected Set-Cookie header from login response");
  const firstPart = setCookie.split(";")[0];
  assert.ok(
    firstPart.startsWith("kuotakerja_session="),
    `Unexpected cookie name: ${firstPart}`
  );
  return firstPart;
}

async function resetDeterministicState() {
  const tenant = await prisma.tenant.findUniqueOrThrow({
    where: { slug: "mitra-karya" },
  });

  // Ensure seeded tenant has email + known passwordHash + initial creditBalance = 100
  await prisma.tenant.update({
    where: { id: tenant.id },
    data: {
      email: TENANT_EMAIL,
      passwordHash: hashPassword(TENANT_PASSWORD),
      creditBalance: 100,
    },
  });

  const project = await prisma.project.findFirstOrThrow({
    where: { tenantId: tenant.id, code: "#SATPAM-BDG" },
  });

  // Remove previous test candidate (6281298765432) and related non-seed ledger/messages cleanly
  await prisma.whatsAppMessage.deleteMany({
    where: { tenantId: tenant.id, waPhone: "6281298765432" },
  });
  await prisma.creditLedger.deleteMany({
    where: {
      tenantId: tenant.id,
      NOT: { idempotencyKey: "seed:initial-topup:mitra-karya" },
    },
  });
  await prisma.interviewSlot.updateMany({
    where: { projectId: project.id },
    data: {
      status: SlotStatus.AVAILABLE,
      candidateId: null,
      bookedAt: null,
      reminder24hSentAt: null,
      reminder3hSentAt: null,
    },
  });
  await prisma.candidate.deleteMany({
    where: { projectId: project.id, waPhone: "6281298765432" },
  });

  // Ensure tomorrow 09:00-10:00 WIB slot exists and is in the future
  const slots = await prisma.interviewSlot.findMany({
    where: { projectId: project.id },
    orderBy: { startTime: "asc" },
  });
  assert.ok(slots.length >= 1, "Expected at least 1 InterviewSlot on #SATPAM-BDG");

  const wibOffsetMs = 7 * 60 * 60 * 1000;
  const wibNow = new Date(Date.now() + wibOffsetMs);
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
  const start0900 = new Date(
    tomorrowWib.getTime() + 9 * 60 * 60 * 1000 - wibOffsetMs
  );
  const end1000 = new Date(
    tomorrowWib.getTime() + 10 * 60 * 60 * 1000 - wibOffsetMs
  );

  await prisma.interviewSlot.update({
    where: { id: slots[0].id },
    data: { startTime: start0900, endTime: end1000 },
  });

  return { tenant, project, targetSlotId: slots[0].id };
}

async function run() {
  console.log("0. Resetting deterministic baseline for #SATPAM-BDG...");
  const { tenant, project, targetSlotId } = await resetDeterministicState();

  // -------------------------------------------------------------------------
  // 0b. Multi-Subdomain Routing Checks (port 3010 via X-Forwarded-Host)
  // -------------------------------------------------------------------------
  console.log("0b. Verifying multi-subdomain routing across 5 portals...");
  const apexRes = await fetch(`${BASE_URL}/`, {
    headers: { "X-Forwarded-Host": "kuotakerja.com:3010" },
  });
  assert.equal(apexRes.status, 200);
  const apexHtml = await apexRes.text();
  assert.ok(
    apexHtml.includes("Rekrut Ribuan Kandidat Siap Kerja"),
    "Apex domain must serve B2B marketing landing page"
  );

  const jobsPortalRes = await fetch(`${BASE_URL}/`, {
    headers: { "X-Forwarded-Host": "jobs.kuotakerja.com:3010" },
  });
  assert.equal(jobsPortalRes.status, 200);
  const jobsPortalHtml = await jobsPortalRes.text();
  assert.ok(jobsPortalHtml.includes("#SATPAM-BDG"));

  const clientPortalRes = await fetch(`${BASE_URL}/`, {
    headers: { "X-Forwarded-Host": "client.kuotakerja.com:3010" },
  });
  assert.equal(clientPortalRes.status, 200);
  const clientPortalHtml = await clientPortalRes.text();
  assert.ok(clientPortalHtml.includes("Shortlist"));

  const adminUnauth = await fetch(`${BASE_URL}/`, {
    redirect: "manual",
    headers: { "X-Forwarded-Host": "admin.kuotakerja.com:3010" },
  });
  assert.equal(adminUnauth.status, 307);
  assert.ok((adminUnauth.headers.get("location") || "").includes("/admin/login"));

  if (ADMIN_PASSWORD) {
    const adminLogin = await fetch(`${BASE_URL}/api/admin/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Forwarded-Host": "admin.kuotakerja.com:3010",
      },
      body: JSON.stringify({ password: ADMIN_PASSWORD }),
    });
    assert.equal(adminLogin.status, 200);
    const adminCookie = (adminLogin.headers.get("set-cookie") || "").split(";")[0];
    const adminHome = await fetch(`${BASE_URL}/`, {
      headers: {
        "X-Forwarded-Host": "admin.kuotakerja.com:3010",
        Cookie: adminCookie,
      },
    });
    assert.equal(adminHome.status, 200);
    const adminHtml = await adminHome.text();
    assert.ok(adminHtml.includes("SaaS Admin Console"));
  }

  // -------------------------------------------------------------------------
  // 1. Business Front, Auth Gating & Login
  // -------------------------------------------------------------------------
  console.log("1. Verifying unauthenticated route protection & tenant login...");
  const tenantUnauthRoot = await fetch(`${BASE_URL}/`, {
    redirect: "manual",
    headers: { "X-Forwarded-Host": "tenant.kuotakerja.com:3010" },
  });
  assert.equal(tenantUnauthRoot.status, 307);
  assert.ok((tenantUnauthRoot.headers.get("location") || "").includes("/login"));

  for (const protectedPath of ["/overview", "/candidates", "/billing", "/talent-pool"]) {
    const res = await fetch(`${BASE_URL}${protectedPath}`, {
      redirect: "manual",
      headers: { "X-Forwarded-Host": "tenant.kuotakerja.com:3010" },
    });
    assert.equal(
      res.status,
      307,
      `Expected 307 redirect for unauthenticated ${protectedPath}, got ${res.status}`
    );
    const location = res.headers.get("location") || "";
    assert.ok(
      location.includes("/login"),
      `Expected redirect to /login for ${protectedPath}, got ${location}`
    );
  }

  const unauthApi = await fetch(`${BASE_URL}/api/projects`);
  assert.equal(unauthApi.status, 401, "Expected 401 on unauthenticated /api/projects");

  const loginPageRes = await fetch(`${BASE_URL}/login`);
  assert.equal(loginPageRes.status, 200);
  const loginHtml = await loginPageRes.text();
  assert.ok(loginHtml.includes("kuota"), "Business front /login must render branding");

  const badLogin = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: TENANT_EMAIL, password: "wrong-password" }),
  });
  assert.equal(badLogin.status, 401, "Wrong password must return 401");

  const goodLogin = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: TENANT_EMAIL, password: TENANT_PASSWORD }),
  });
  assert.equal(goodLogin.status, 200, "Valid tenant login must succeed");
  const sessionCookie = extractSessionCookie(goodLogin);

  const meRes = await fetch(`${BASE_URL}/api/auth/me`, {
    headers: { Cookie: sessionCookie },
  });
  assert.equal(meRes.status, 200);
  const meJson = (await meRes.json()) as { tenant: { creditBalance: number } };
  assert.equal(meJson.tenant.creditBalance, 100, "Initial credit balance must be 100");

  const billingInitial = await fetch(`${BASE_URL}/billing`, {
    headers: { Cookie: sessionCookie },
  });
  assert.equal(billingInitial.status, 200);
  const billingInitialHtml = await billingInitial.text();
  assert.ok(billingInitialHtml.includes("100"), "/billing must show 100 credits initially");

  // -------------------------------------------------------------------------
  // 2. WhatsApp Intake, Atomic Credit Deduction (100 -> 99) & Magic Link
  // -------------------------------------------------------------------------
  console.log("2. Verifying concurrent WA intake & atomic credit deduction (100 -> 99)...");
  const simPayload = {
    tenantId: tenant.id,
    projectCode: project.code,
    waPhone: "6281298765432",
    waProfileName: "Budi Pratama",
    messageBody: `Halo admin, saya ingin melamar ${project.code}`,
  };

  const [simRes1, simRes2] = await Promise.all([
    fetch(`${BASE_URL}/api/dev/simulate-whatsapp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(simPayload),
    }),
    fetch(`${BASE_URL}/api/dev/simulate-whatsapp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(simPayload),
    }),
  ]);
  assert.equal(simRes1.status, 200);
  assert.equal(simRes2.status, 200);

  const simData1 = (await simRes1.json()) as {
    result: {
      candidateId: string;
      magicLinkToken: string;
      creditDeducted: boolean;
      creditBalanceAfter: number;
    };
  };
  const simData2 = (await simRes2.json()) as {
    result: {
      candidateId: string;
      magicLinkToken: string;
      creditDeducted: boolean;
      creditBalanceAfter: number;
    };
  };

  assert.equal(simData1.result.candidateId, simData2.result.candidateId);
  assert.equal(
    simData1.result.magicLinkToken,
    simData2.result.magicLinkToken,
    "Concurrent WA intake must preserve identical magicLinkToken"
  );
  const token = simData1.result.magicLinkToken;
  const candidateId = simData1.result.candidateId;
  assert.ok(token.length > 10);

  const refreshedTenant = await prisma.tenant.findUniqueOrThrow({
    where: { id: tenant.id },
  });
  assert.equal(
    refreshedTenant.creditBalance,
    99,
    "Concurrent duplicate WA intake must deduct exactly 1 credit (100 -> 99)"
  );

  const deductions = await prisma.creditLedger.findMany({
    where: {
      tenantId: tenant.id,
      type: CreditEntryType.SCREENING_DEDUCTION,
    },
  });
  assert.equal(deductions.length, 1);
  assert.equal(deductions[0].delta, -1);
  assert.equal(deductions[0].balanceAfter, 99);

  const waLogsAfterIntake = await prisma.whatsAppMessage.findMany({
    where: { candidateId },
  });
  assert.ok(
    waLogsAfterIntake.some(
      (m) => m.direction === "OUTBOUND" && m.body.includes(`/apply/${token}`)
    ),
    "Outbound WA message must contain Magic Link"
  );

  // -------------------------------------------------------------------------
  // 3. Candidate Application Steps 1–3 on /apply/[token]
  // -------------------------------------------------------------------------
  console.log("3. Verifying candidate application Steps 1–3...");
  const applyPageBefore = await fetch(`${BASE_URL}/apply/${token}`);
  assert.equal(applyPageBefore.status, 200);
  const applyPageHtmlBefore = await applyPageBefore.text();
  assert.ok(applyPageHtmlBefore.includes("#SATPAM-BDG"));

  // Step 1: Knockout
  const koRes = await fetch(`${BASE_URL}/api/apply/${token}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "SUBMIT_KNOCKOUT",
      fullName: "Budi Pratama",
      domicile: "Antapani, Kota Bandung",
      answers: {
        q_gada_pratama: "YA",
        q_tinggi_badan: 173,
      },
    }),
  });
  assert.equal(koRes.status, 200);
  const koJson = (await koRes.json()) as { passed: boolean; status: string };
  assert.equal(koJson.passed, true);
  assert.equal(koJson.status, "PENDING_DOCUMENTS");

  // Step 2: Verify upload guard + persist verified KTP, SKCK, Gada Pratama
  const badUploadRes = await fetch(`${BASE_URL}/api/apply/${token}/documents`, {
    method: "POST",
    body: new FormData(),
  });
  assert.equal(badUploadRes.status, 400, "Empty multipart upload must fail with 400");

  const sixMonthsLater = new Date();
  sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);

  const verifiedDocs: Array<{
    type: DocumentType;
    filePath: string;
    expiryDate: Date | null;
    extractedData: Record<string, string>;
  }> = [
    {
      type: DocumentType.KTP,
      filePath: `${tenant.id}/${candidateId}/ktp-budi.jpg`,
      expiryDate: null,
      extractedData: {
        fullName: "BUDI PRATAMA",
        idNumber: "3273121504960004",
        domicile: "KEC. ANTAPANI, KOTA BANDUNG",
        issuingAuthority: "KOTA BANDUNG",
      },
    },
    {
      type: DocumentType.SKCK,
      filePath: `${tenant.id}/${candidateId}/skck-budi.jpg`,
      expiryDate: sixMonthsLater,
      extractedData: {
        fullName: "BUDI PRATAMA",
        idNumber: "SKCK/YANMAS/1428/XII/2026/INTELKAM",
        issuingAuthority: "POLRESTABES BANDUNG",
      },
    },
    {
      type: DocumentType.SERTIFIKAT,
      filePath: `${tenant.id}/${candidateId}/sertifikat-budi.jpg`,
      expiryDate: null,
      extractedData: {
        fullName: "BUDI PRATAMA",
        idNumber: "GP-JBR-2024-08912",
        issuingAuthority: "POLDA JAWA BARAT (GADA PRATAMA)",
      },
    },
  ];

  for (const d of verifiedDocs) {
    await prisma.document.upsert({
      where: { candidateId_type: { candidateId, type: d.type } },
      update: {
        filePath: d.filePath,
        mimeType: "image/jpeg",
        fileSize: 245760,
        verificationStatus: DocumentVerificationStatus.VERIFIED,
        isReadable: true,
        detectedType: d.type,
        typeMatches: true,
        expiryDate: d.expiryDate,
        isExpired: false,
        extractedData: d.extractedData,
        verifiedAt: new Date(),
      },
      create: {
        candidateId,
        type: d.type,
        filePath: d.filePath,
        mimeType: "image/jpeg",
        fileSize: 245760,
        verificationStatus: DocumentVerificationStatus.VERIFIED,
        isReadable: true,
        detectedType: d.type,
        typeMatches: true,
        expiryDate: d.expiryDate,
        isExpired: false,
        extractedData: d.extractedData,
        verifiedAt: new Date(),
      },
    });
  }

  await prisma.candidate.update({
    where: { id: candidateId },
    data: {
      status: CandidateStatus.VERIFIED,
      nik: "3273121504960004",
    },
  });

  // Step 3: Book 09:00-10:00 WIB slot & verify WA confirmation
  const bookRes = await fetch(`${BASE_URL}/api/apply/${token}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "BOOK_SLOT",
      slotId: targetSlotId,
    }),
  });
  assert.equal(bookRes.status, 200);
  const bookJson = (await bookRes.json()) as {
    booked: boolean;
    status: string;
    whatsappSent: boolean;
  };
  assert.equal(bookJson.booked, true);
  assert.equal(bookJson.status, "INTERVIEW_SCHEDULED");
  assert.equal(bookJson.whatsappSent, true);

  // Double-booking attempt must return 409
  const duplicateBook = await fetch(`${BASE_URL}/api/apply/${token}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "BOOK_SLOT",
      slotId: targetSlotId,
    }),
  });
  assert.equal(duplicateBook.status, 409);

  const lockedSlot = await prisma.interviewSlot.findUniqueOrThrow({
    where: { id: targetSlotId },
  });
  assert.equal(lockedSlot.status, SlotStatus.BOOKED);
  assert.equal(lockedSlot.candidateId, candidateId);

  const waLogsAfterBooking = await prisma.whatsAppMessage.findMany({
    where: { candidateId, direction: "OUTBOUND" },
    orderBy: { createdAt: "desc" },
  });
  assert.ok(
    waLogsAfterBooking[0]?.body.includes("WIB"),
    "Latest outbound WA message must be interview confirmation in WIB"
  );

  // -------------------------------------------------------------------------
  // 4. Tenant Pipeline, Client Shortlist & Closing Persistence
  // -------------------------------------------------------------------------
  console.log("4. Verifying dashboard views, client shortlist curation & closing...");
  for (const path of ["/", "/candidates", "/billing", "/talent-pool", "/dev/wa-simulator"]) {
    const res = await fetch(`${BASE_URL}${path}`, {
      headers: {
        Cookie: sessionCookie,
        "X-Forwarded-Host": "tenant.kuotakerja.com:3010",
      },
    });
    assert.equal(res.status, 200, `Expected 200 for authenticated ${path}`);
    const html = await res.text();
    assert.ok(html.includes("99"), `Expected credit balance 99 on ${path}`);
  }

  // Curate/Add Budi Pratama to Client Shortlist
  const shortlistPatch = await fetch(`${BASE_URL}/api/candidates/${candidateId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Cookie: sessionCookie,
    },
    body: JSON.stringify({
      status: "SHORTLISTED",
      shortlisted: true,
      closingNotes: "Dokumen KTP, SKCK, dan Gada Pratama lengkap.",
    }),
  });
  assert.equal(shortlistPatch.status, 200);
  const shortlistPatchJson = (await shortlistPatch.json()) as {
    candidate: { status: string; shortlistedAt: string | null };
    auditLog: { action: string };
  };
  assert.equal(shortlistPatchJson.candidate.status, "SHORTLISTED");
  assert.ok(shortlistPatchJson.candidate.shortlistedAt);
  assert.equal(shortlistPatchJson.auditLog.action, "SHORTLISTED");

  // Client Shortlist Portal check before closing
  const shortlistRes1 = await fetch(
    `${BASE_URL}/shortlist/${project.shortlistToken}`
  );
  assert.equal(shortlistRes1.status, 200);
  const shortlistHtml1 = await shortlistRes1.text();
  assert.ok(shortlistHtml1.includes("Budi Pratama"));
  assert.ok(shortlistHtml1.includes("Dikurasi Agensi"));
  assert.ok(shortlistHtml1.includes("SERTIFIKAT"));

  // Record Final Closing Decision (HIRED)
  const closingNotes = "Diterima penempatan Satpam PT Graha Sentosa Bandung";
  const closingPatch = await fetch(`${BASE_URL}/api/candidates/${candidateId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Cookie: sessionCookie,
    },
    body: JSON.stringify({
      closingDecision: "HIRED",
      closingNotes,
    }),
  });
  assert.equal(closingPatch.status, 200);
  const closingJson = (await closingPatch.json()) as {
    candidate: {
      status: string;
      closingDecision: string;
      closingNotes: string;
      closedAt: string;
    };
    auditLog: { action: string; toStatus: string };
  };
  assert.equal(closingJson.candidate.status, "HIRED");
  assert.equal(closingJson.candidate.closingDecision, "HIRED");
  assert.equal(closingJson.candidate.closingNotes, closingNotes);
  assert.ok(closingJson.candidate.closedAt);
  assert.equal(closingJson.auditLog.action, "CLOSING_DECISION");

  // Reload checks: confirm Closing persists across page reloads
  const reloadedCandidates = await fetch(`${BASE_URL}/candidates`, {
    headers: { Cookie: sessionCookie },
  });
  assert.equal(reloadedCandidates.status, 200);
  const reloadedCandidatesHtml = await reloadedCandidates.text();
  assert.ok(reloadedCandidatesHtml.includes("Budi Pratama"));
  assert.ok(reloadedCandidatesHtml.includes("Diterima Kerja"));
  assert.ok(reloadedCandidatesHtml.includes(closingNotes));

  const reloadedShortlist = await fetch(
    `${BASE_URL}/shortlist/${project.shortlistToken}`
  );
  assert.equal(reloadedShortlist.status, 200);
  const reloadedShortlistHtml = (await reloadedShortlist.text()).replace(
    /<!--[\s\S]*?-->/g,
    ""
  );
  assert.ok(reloadedShortlistHtml.includes("Keputusan Akhir (Closing): HIRED"));
  assert.ok(reloadedShortlistHtml.includes(closingNotes));

  // Verify audit logs in DB
  const auditLogs = await prisma.candidateAuditLog.findMany({
    where: { candidateId },
    orderBy: { createdAt: "asc" },
  });
  assert.equal(auditLogs.length, 2);
  assert.equal(auditLogs[0].action, "SHORTLISTED");
  assert.equal(auditLogs[1].action, "CLOSING_DECISION");

  // Logout verification
  const logoutRes = await fetch(`${BASE_URL}/api/auth/logout`, {
    method: "POST",
    headers: { Cookie: sessionCookie },
  });
  assert.equal(logoutRes.status, 200);

  console.log("\n✅ ALL E2E CHECKS PASSED!");
  console.log({
    tenantEmail: TENANT_EMAIL,
    creditBalance: refreshedTenant.creditBalance,
    candidateId,
    magicLinkUrl: `http://jobs.kuotakerja.com:3010/apply/${token}`,
    shortlistUrl: `http://client.kuotakerja.com:3010/shortlist/${project.shortlistToken}`,
    finalStatus: "HIRED",
  });
}

run()
  .catch((err) => {
    console.error("❌ E2E verification failed:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
