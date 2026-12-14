import { CreditEntryType, CreditLedger, Prisma } from "@prisma/client";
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
  ledger: CreditLedger;
  balanceAfter: number;
};

/**
 * Atomically deducts 1 screening credit using idempotencyKey `screen:<projectId>:<waPhone>`.
 * Throws InsufficientCreditsError if the tenant's credit balance is 0.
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
          ledger: existing,
          balanceAfter: existing.balanceAfter,
        };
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
        const tenant = await tx.tenant.findUnique({
          where: { id: input.tenantId },
          select: { creditBalance: true },
        });
        if (!tenant) {
          throw new TenantNotFoundError(input.tenantId);
        }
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
            `Screening applicant ${input.waPhone} for project ${input.projectId}`,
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

/**
 * Atomically increments Tenant.creditBalance and records a TOP_UP CreditLedger entry.
 * Defaults to a 3-month PAYG expiry window if expiresAt is not provided.
 */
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

/**
 * Atomically refunds +1 credit and records a REFUND CreditLedger entry.
 */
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
