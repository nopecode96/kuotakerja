import crypto from "node:crypto";
import {
  CreditEntryType,
  CreditLedger,
  CreditOrderStatus,
  Prisma,
  ReplacementClaimStatus,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";

export class InsufficientCreditsError extends Error {
  readonly tenantId: string;
  readonly currentBalance: number;

  constructor(tenantId: string, currentBalance = 0) {
    super(`Tenant ${tenantId} has insufficient credits (balance: ${currentBalance}).`);
    this.name = "InsufficientCreditsError";
    this.tenantId = tenantId;
    this.currentBalance = currentBalance;
  }
}

export class TenantNotFoundError extends Error {
  readonly tenantId: string;

  constructor(tenantId: string) {
    super(`Tenant ${tenantId} was not found.`);
    this.name = "TenantNotFoundError";
    this.tenantId = tenantId;
  }
}

export const CREDIT_PLANS = {
  PAYG_500: {
    code: "PAYG_500" as const,
    name: "Starter PAYG 500 Kredit",
    amount: 500,
    amountIdr: 250_000,
    expiresInMonths: 3,
    description: "Top-up Paket PAYG 500 Kredit (Masa berlaku 3 bulan)",
  },
  PRO_1500: {
    code: "PRO_1500" as const,
    name: "Growth Agency 1.500 Kredit",
    amount: 1500,
    amountIdr: 650_000,
    expiresInMonths: 12,
    description: "Top-up Paket PRO 1.500 Kredit (Masa berlaku 12 bulan)",
  },
  ENTERPRISE_5000: {
    code: "ENTERPRISE_5000" as const,
    name: "Enterprise Outsourcing 5.000 Kredit",
    amount: 5000,
    amountIdr: 1_900_000,
    expiresInMonths: 12,
    description: "Top-up Paket Enterprise 5.000 Kredit (Masa berlaku 12 bulan)",
  },
} as const;

export type CreditPlanCode = keyof typeof CREDIT_PLANS;

export function buildScreeningIdempotencyKey(
  projectId: string,
  waPhone: string
): string {
  return `screen:${projectId}:${waPhone}`;
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

export type DeductScreeningCreditInput = {
  tenantId: string;
  projectId: string;
  candidateId?: string | null;
  waPhone: string;
  description?: string;
};

export type DeductScreeningCreditResult = {
  alreadyDeducted: boolean;
  dedupReason?: "SAME_PROJECT" | "TENANT_DEDUP_WINDOW" | "REPLACEMENT_GUARANTEE";
  ledger: CreditLedger | null;
  balanceAfter: number;
};

/**
 * Atomically deducts 1 screening credit with:
 * 1) Exact project+phone idempotency (`screen:<projectId>:<waPhone>`)
 * 2) Cross-project applicant deduplication within Tenant.dedupWindowDays
 * 3) Replacement Guarantee exemption when an OPEN ReplacementClaim covers this project
 */
export async function deductScreeningCredit(
  input: DeductScreeningCreditInput
): Promise<DeductScreeningCreditResult> {
  const idempotencyKey = buildScreeningIdempotencyKey(
    input.projectId,
    input.waPhone
  );

  try {
    return await prisma.$transaction(async (tx) => {
      const existing = await tx.creditLedger.findUnique({
        where: { idempotencyKey },
      });

      if (existing) {
        return {
          alreadyDeducted: true,
          dedupReason: "SAME_PROJECT",
          ledger: existing,
          balanceAfter: existing.balanceAfter,
        };
      }

      const tenant = await tx.tenant.findUnique({
        where: { id: input.tenantId },
        select: {
          creditBalance: true,
          dedupWindowDays: true,
        },
      });
      if (!tenant) {
        throw new TenantNotFoundError(input.tenantId);
      }

      // Check Replacement Guarantee claim for this project
      const openReplacement = await tx.replacementClaim.findFirst({
        where: {
          tenantId: input.tenantId,
          projectId: input.projectId,
          status: ReplacementClaimStatus.OPEN,
          freeCreditGranted: true,
          guaranteeExpiresAt: { gt: new Date() },
        },
        select: { id: true },
      });

      if (openReplacement) {
        return {
          alreadyDeducted: true,
          dedupReason: "REPLACEMENT_GUARANTEE",
          ledger: null,
          balanceAfter: tenant.creditBalance,
        };
      }

      // Check cross-project applicant deduplication within dedupWindowDays
      if (tenant.dedupWindowDays > 0) {
        const windowStart = new Date(
          Date.now() - tenant.dedupWindowDays * 24 * 60 * 60 * 1000
        );
        const recentSameApplicant = await tx.candidate.findFirst({
          where: {
            tenantId: input.tenantId,
            waPhone: input.waPhone,
            projectId: { not: input.projectId },
            createdAt: { gte: windowStart },
          },
          select: { id: true, projectId: true },
        });

        if (recentSameApplicant) {
          const priorLedger = await tx.creditLedger.findFirst({
            where: {
              tenantId: input.tenantId,
              candidateId: recentSameApplicant.id,
              type: CreditEntryType.SCREENING_DEDUCTION,
              createdAt: { gte: windowStart },
            },
          });
          if (priorLedger) {
            return {
              alreadyDeducted: true,
              dedupReason: "TENANT_DEDUP_WINDOW",
              ledger: priorLedger,
              balanceAfter: tenant.creditBalance,
            };
          }
        }
      }

      const updatedRows = await tx.$queryRaw<{ creditBalance: number }[]>`
        UPDATE "Tenant"
        SET "creditBalance" = "creditBalance" - 1,
            "updatedAt" = NOW()
        WHERE "id" = ${input.tenantId}
          AND "creditBalance" >= 1
        RETURNING "creditBalance"
      `;

      if (updatedRows.length === 0) {
        throw new InsufficientCreditsError(input.tenantId, tenant.creditBalance);
      }

      const balanceAfter = updatedRows[0].creditBalance;

      const ledger = await tx.creditLedger.create({
        data: {
          tenantId: input.tenantId,
          projectId: input.projectId,
          candidateId: input.candidateId ?? null,
          delta: -1,
          balanceAfter,
          type: CreditEntryType.SCREENING_DEDUCTION,
          description:
            input.description ??
            `Screening pelamar unik ${input.waPhone} untuk proyek ${input.projectId}`,
          idempotencyKey,
        },
      });

      return {
        alreadyDeducted: false,
        ledger,
        balanceAfter,
      };
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      const existing = await prisma.creditLedger.findUnique({
        where: { idempotencyKey },
      });
      if (existing) {
        return {
          alreadyDeducted: true,
          dedupReason: "SAME_PROJECT",
          ledger: existing,
          balanceAfter: existing.balanceAfter,
        };
      }
    }
    throw error;
  }
}

export type TopUpCreditsInput = {
  tenantId: string;
  amount: number;
  description: string;
  expiresAt?: Date;
  idempotencyKey?: string;
};

export type CreditMutationResult = {
  alreadyProcessed: boolean;
  ledger: CreditLedger;
  balanceAfter: number;
};

export async function topUpCredits(
  input: TopUpCreditsInput
): Promise<CreditMutationResult> {
  if (!Number.isInteger(input.amount) || input.amount <= 0) {
    throw new Error("Top-up amount must be a positive integer.");
  }

  const expiresAt =
    input.expiresAt ??
    (() => {
      const d = new Date();
      d.setMonth(d.getMonth() + 3);
      return d;
    })();

  try {
    return await prisma.$transaction(async (tx) => {
      if (input.idempotencyKey) {
        const existing = await tx.creditLedger.findUnique({
          where: { idempotencyKey: input.idempotencyKey },
        });
        if (existing) {
          return {
            alreadyProcessed: true,
            ledger: existing,
            balanceAfter: existing.balanceAfter,
          };
        }
      }

      const updatedRows = await tx.$queryRaw<{ creditBalance: number }[]>`
        UPDATE "Tenant"
        SET "creditBalance" = "creditBalance" + ${input.amount},
            "updatedAt" = NOW()
        WHERE "id" = ${input.tenantId}
        RETURNING "creditBalance"
      `;

      if (updatedRows.length === 0) {
        throw new TenantNotFoundError(input.tenantId);
      }

      const balanceAfter = updatedRows[0].creditBalance;

      const ledger = await tx.creditLedger.create({
        data: {
          tenantId: input.tenantId,
          delta: input.amount,
          balanceAfter,
          type: CreditEntryType.TOP_UP,
          description: input.description,
          idempotencyKey: input.idempotencyKey ?? null,
          expiresAt,
        },
      });

      return {
        alreadyProcessed: false,
        ledger,
        balanceAfter,
      };
    });
  } catch (error) {
    if (input.idempotencyKey && isUniqueConstraintError(error)) {
      const existing = await prisma.creditLedger.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
      });
      if (existing) {
        return {
          alreadyProcessed: true,
          ledger: existing,
          balanceAfter: existing.balanceAfter,
        };
      }
    }
    throw error;
  }
}

export type RefundCreditInput = {
  tenantId: string;
  projectId?: string | null;
  candidateId?: string | null;
  reason: string;
  idempotencyKey: string;
};

export async function refundCredit(
  input: RefundCreditInput
): Promise<CreditMutationResult> {
  try {
    return await prisma.$transaction(async (tx) => {
      const existing = await tx.creditLedger.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
      });

      if (existing) {
        return {
          alreadyProcessed: true,
          ledger: existing,
          balanceAfter: existing.balanceAfter,
        };
      }

      const updatedRows = await tx.$queryRaw<{ creditBalance: number }[]>`
        UPDATE "Tenant"
        SET "creditBalance" = "creditBalance" + 1,
            "updatedAt" = NOW()
        WHERE "id" = ${input.tenantId}
        RETURNING "creditBalance"
      `;

      if (updatedRows.length === 0) {
        throw new TenantNotFoundError(input.tenantId);
      }

      const balanceAfter = updatedRows[0].creditBalance;

      const ledger = await tx.creditLedger.create({
        data: {
          tenantId: input.tenantId,
          projectId: input.projectId ?? null,
          candidateId: input.candidateId ?? null,
          delta: 1,
          balanceAfter,
          type: CreditEntryType.REFUND,
          description: input.reason,
          idempotencyKey: input.idempotencyKey,
        },
      });

      return {
        alreadyProcessed: false,
        ledger,
        balanceAfter,
      };
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      const existing = await prisma.creditLedger.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
      });
      if (existing) {
        return {
          alreadyProcessed: true,
          ledger: existing,
          balanceAfter: existing.balanceAfter,
        };
      }
    }
    throw error;
  }
}

/**
 * Creates a PENDING CreditOrder invoice ready for payment gateway webhook confirmation.
 */
export async function createCreditOrder(params: {
  tenantId: string;
  planCode: CreditPlanCode;
}) {
  const plan = CREDIT_PLANS[params.planCode];
  const externalRef = `KK-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  return prisma.creditOrder.create({
    data: {
      tenantId: params.tenantId,
      planCode: plan.code,
      creditAmount: plan.amount,
      amountIdr: plan.amountIdr,
      status: CreditOrderStatus.PENDING,
      externalRef,
      expiresAt,
      metadata: {
        planName: plan.name,
        expiresInMonths: plan.expiresInMonths,
      },
    },
  });
}

/**
 * Idempotently marks a CreditOrder PAID/FAILED/EXPIRED from payment webhook and credits Tenant balance.
 */
export async function processCreditOrderPayment(params: {
  externalRef: string;
  status: "PAID" | "FAILED" | "EXPIRED";
  gatewayMetadata?: Record<string, unknown>;
}) {
  const order = await prisma.creditOrder.findUnique({
    where: { externalRef: params.externalRef },
  });
  if (!order) return null;

  if (order.status === CreditOrderStatus.PAID) {
    return { order, alreadyProcessed: true, balanceAfter: null };
  }

  if (params.status !== "PAID") {
    const updated = await prisma.creditOrder.update({
      where: { id: order.id },
      data: {
        status:
          params.status === "EXPIRED"
            ? CreditOrderStatus.EXPIRED
            : CreditOrderStatus.FAILED,
      },
    });
    return { order: updated, alreadyProcessed: false, balanceAfter: null };
  }

  const plan =
    CREDIT_PLANS[order.planCode as CreditPlanCode] ?? CREDIT_PLANS.PAYG_500;
  const creditExpires = new Date();
  creditExpires.setMonth(creditExpires.getMonth() + plan.expiresInMonths);

  const mutation = await topUpCredits({
    tenantId: order.tenantId,
    amount: order.creditAmount,
    description: `Pembayaran Invoice ${order.externalRef} (${plan.name})`,
    expiresAt: creditExpires,
    idempotencyKey: `order:${order.externalRef}`,
  });

  const updatedOrder = await prisma.creditOrder.update({
    where: { id: order.id },
    data: {
      status: CreditOrderStatus.PAID,
      paidAt: new Date(),
      ...(params.gatewayMetadata
        ? {
            metadata: {
              ...((order.metadata as Record<string, unknown>) ?? {}),
              ...params.gatewayMetadata,
            } as Prisma.InputJsonValue,
          }
        : {}),
    },
  });

  return {
    order: updatedOrder,
    alreadyProcessed: mutation.alreadyProcessed,
    balanceAfter: mutation.balanceAfter,
  };
}
