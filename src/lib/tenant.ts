import { prisma } from "@/lib/prisma";

/**
 * Resolves the active agency tenant from PostgreSQL.
 * Accepts an optional slug or id; defaults to "mitra-karya" or the earliest created tenant.
 * Returns null if no tenant exists in the database (never returns hardcoded mock data).
 */
export async function resolveActiveTenant(options?: {
  tenantSlug?: string | null;
  tenantId?: string | null;
}) {
  if (options?.tenantId) {
    return prisma.tenant.findUnique({ where: { id: options.tenantId } });
  }

  if (options?.tenantSlug) {
    return prisma.tenant.findUnique({ where: { slug: options.tenantSlug } });
  }

  const preferred = await prisma.tenant.findUnique({
    where: { slug: "mitra-karya" },
  });
  if (preferred) {
    return preferred;
  }

  return prisma.tenant.findFirst({
    orderBy: { createdAt: "asc" },
  });
}
