import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { PrismaClient, RegencyType } from "@prisma/client";
import { z } from "zod";

const prisma = new PrismaClient();

const DEFAULT_SOURCE_URL =
  "https://raw.githubusercontent.com/cahyadsn/wilayah/master/db/wilayah.sql";
const CACHE_FILE = path.resolve(process.cwd(), ".cache/wilayah/wilayah.sql");

const RegionRowSchema = z.object({
  code: z.string().min(2).max(13),
  name: z.string().min(1).max(120),
});

function toSlug(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-");
}

function unescapeSqlString(raw: string): string {
  return raw.replace(/''/g, "'").replace(/\\'/g, "'").trim();
}

/**
 * Parses `('kode','nama')` tuples from cahyadsn/wilayah SQL dump into
 * Province (XX), Regency (XX.YY), and District (XX.YY.ZZ) buckets.
 */
function parseWilayahSql(sqlText: string) {
  const tupleRegex = /\('(\d{2}(?:\.\d{2}){0,3})','((?:[^'\\]|\\.|'')*)'\)/g;

  const provinces: Array<{ code: string; name: string; slug: string }> = [];
  const regencies: Array<{
    code: string;
    provinceCode: string;
    type: RegencyType;
    name: string;
    slug: string;
  }> = [];
  const districts: Array<{
    code: string;
    regencyCode: string;
    name: string;
  }> = [];

  const seenCodes = new Set<string>();
  let match: RegExpExecArray | null;

  while ((match = tupleRegex.exec(sqlText)) !== null) {
    const validated = RegionRowSchema.safeParse({
      code: match[1],
      name: unescapeSqlString(match[2]),
    });
    if (!validated.success) continue;

    const { code, name } = validated.data;
    if (seenCodes.has(code)) continue;
    seenCodes.add(code);

    if (/^\d{2}$/.test(code)) {
      provinces.push({ code, name, slug: toSlug(name) });
    } else if (/^\d{2}\.\d{2}$/.test(code)) {
      const provinceCode = code.slice(0, 2);
      const isKota = /^kota\b/i.test(name);
      regencies.push({
        code,
        provinceCode,
        type: isKota ? RegencyType.KOTA : RegencyType.KABUPATEN,
        name,
        slug: toSlug(name),
      });
    } else if (/^\d{2}\.\d{2}\.\d{2}$/.test(code)) {
      const regencyCode = code.slice(0, 5);
      districts.push({
        code,
        regencyCode,
        name,
      });
    }
  }

  if (provinces.length < 34 || regencies.length < 400 || districts.length < 6000) {
    throw new Error(
      `Dataset validation failed: got ${provinces.length} provinces, ${regencies.length} regencies, ${districts.length} districts.`
    );
  }

  return { provinces, regencies, districts };
}

async function loadSqlDataset(options: {
  sourceUrl: string;
  refresh: boolean;
  offline: boolean;
}): Promise<{ sqlText: string; fromCache: boolean }> {
  if (!options.refresh) {
    try {
      const cached = await fs.readFile(CACHE_FILE, "utf8");
      if (cached.length > 100_000) {
        return { sqlText: cached, fromCache: true };
      }
    } catch {
      // Cache miss -> download unless --offline
    }
  }

  if (options.offline) {
    throw new Error(
      `Offline mode requested but cache file not found at ${CACHE_FILE}.`
    );
  }

  const response = await fetch(options.sourceUrl, {
    headers: { "User-Agent": "KuotaKerjaRegionImporter/1.0" },
  });
  if (!response.ok) {
    throw new Error(
      `Failed to fetch dataset from ${options.sourceUrl}: HTTP ${response.status}`
    );
  }

  const sqlText = await response.text();
  await fs.mkdir(path.dirname(CACHE_FILE), { recursive: true });
  await fs.writeFile(CACHE_FILE, sqlText, "utf8");

  return { sqlText, fromCache: false };
}

function makeCuidLikeId(): string {
  return `reg_${crypto.randomBytes(10).toString("hex")}`;
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const refresh = args.has("--refresh");
  const offline = args.has("--offline");
  const sourceUrl = process.env.WILAYAH_SOURCE_URL || DEFAULT_SOURCE_URL;

  console.log(`[seed-regions] Loading Indonesian administrative dataset...`);
  const { sqlText, fromCache } = await loadSqlDataset({
    sourceUrl,
    refresh,
    offline,
  });
  console.log(
    `[seed-regions] Source: ${fromCache ? `local cache (${CACHE_FILE})` : sourceUrl}`
  );

  const { provinces, regencies, districts } = parseWilayahSql(sqlText);
  console.log(
    `[seed-regions] Parsed ${provinces.length} provinces, ${regencies.length} regencies, ${districts.length} districts.`
  );

  // 1. Idempotent upsert Provinces
  for (const prov of provinces) {
    await prisma.province.upsert({
      where: { code: prov.code },
      update: { name: prov.name, slug: prov.slug },
      create: { code: prov.code, name: prov.name, slug: prov.slug },
    });
  }

  const provinceRows = await prisma.province.findMany({
    select: { id: true, code: true },
  });
  const provinceIdByCode = new Map(provinceRows.map((p) => [p.code, p.id]));

  // 2. Batch idempotent upsert Regencies (ON CONFLICT (code) DO UPDATE preserves existing IDs)
  for (const batch of chunkArray(regencies, 300)) {
    const valid = batch.filter((r) => provinceIdByCode.has(r.provinceCode));
    if (valid.length === 0) continue;

    const ids = valid.map(() => makeCuidLikeId());
    const codes = valid.map((r) => r.code);
    const provinceIds = valid.map((r) => provinceIdByCode.get(r.provinceCode)!);
    const types = valid.map((r) => r.type);
    const names = valid.map((r) => r.name);
    const slugs = valid.map((r) => r.slug);

    await prisma.$executeRaw`
      INSERT INTO "Regency" ("id", "code", "provinceId", "type", "name", "slug", "createdAt", "updatedAt")
      SELECT
        t.id,
        t.code,
        t.province_id,
        t.type_text::"RegencyType",
        t.name,
        t.slug,
        NOW(),
        NOW()
      FROM UNNEST(
        ${ids}::text[],
        ${codes}::text[],
        ${provinceIds}::text[],
        ${types}::text[],
        ${names}::text[],
        ${slugs}::text[]
      ) AS t(id, code, province_id, type_text, name, slug)
      ON CONFLICT ("code") DO UPDATE SET
        "provinceId" = EXCLUDED."provinceId",
        "type" = EXCLUDED."type",
        "name" = EXCLUDED."name",
        "slug" = EXCLUDED."slug",
        "updatedAt" = NOW()
    `;
  }

  const regencyRows = await prisma.regency.findMany({
    select: { id: true, code: true },
  });
  const regencyIdByCode = new Map(regencyRows.map((r) => [r.code, r.id]));

  // 3. Batch idempotent upsert Districts
  for (const batch of chunkArray(districts, 500)) {
    const valid = batch.filter((d) => regencyIdByCode.has(d.regencyCode));
    if (valid.length === 0) continue;

    const ids = valid.map(() => makeCuidLikeId());
    const codes = valid.map((d) => d.code);
    const regencyIds = valid.map((d) => regencyIdByCode.get(d.regencyCode)!);
    const names = valid.map((d) => d.name);

    await prisma.$executeRaw`
      INSERT INTO "District" ("id", "code", "regencyId", "name", "createdAt", "updatedAt")
      SELECT
        t.id,
        t.code,
        t.regency_id,
        t.name,
        NOW(),
        NOW()
      FROM UNNEST(
        ${ids}::text[],
        ${codes}::text[],
        ${regencyIds}::text[],
        ${names}::text[]
      ) AS t(id, code, regency_id, name)
      ON CONFLICT ("code") DO UPDATE SET
        "regencyId" = EXCLUDED."regencyId",
        "name" = EXCLUDED."name",
        "updatedAt" = NOW()
    `;
  }

  const [provCount, regCount, distCount] = await Promise.all([
    prisma.province.count(),
    prisma.regency.count(),
    prisma.district.count(),
  ]);

  // Link seeded #SATPAM-BDG to Jawa Barat (32) / Kota Bandung (32.73) if unlinked
  const jabar = await prisma.province.findUnique({ where: { code: "32" } });
  const kotaBandung = await prisma.regency.findUnique({ where: { code: "32.73" } });
  if (jabar && kotaBandung) {
    await prisma.project.updateMany({
      where: { code: "#SATPAM-BDG", provinceId: null },
      data: {
        category: "Keamanan / Satpam",
        provinceId: jabar.id,
        regencyId: kotaBandung.id,
        location: `${kotaBandung.name}, ${jabar.name}`,
      },
    });
  }

  console.log("[seed-regions] Completed idempotent import:", {
    provinces: provCount,
    regencies: regCount,
    districts: distCount,
  });
}

main()
  .catch((err) => {
    console.error("[seed-regions] Error:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
