import { prisma } from "@/lib/prisma";

export const JOB_CATEGORIES = [
  "Keamanan / Satpam",
  "Driver & Logistik",
  "Operator Produksi",
  "Cleaning Service & Facility",
  "Administrasi & Back Office",
  "Sales, SPG & SPB",
  "Teknisi & Maintenance",
  "Perhotelan & F&B",
  "Lainnya",
] as const;

export type LocationLevel = "province" | "regency" | "district";

export type LocationSuggestion = {
  key: string;
  level: LocationLevel;
  provinceId: string;
  regencyId: string | null;
  districtId: string | null;
  provinceName: string;
  regencyName: string | null;
  districtName: string | null;
  label: string;
  shortLabel: string;
  code: string;
};

export type LocationInputRef = {
  provinceId?: string | null;
  regencyId?: string | null;
  districtId?: string | null;
};

export type LocationMatchStatus = "EXACT" | "PROVINCE" | "NONE" | "UNSET";

export type LocationMatchResult = {
  status: LocationMatchStatus;
  label: string;
  matchedBy: "domicile" | "preference" | null;
};

const ABBREVIATION_MAP: Array<[RegExp, string]> = [
  [/\bkab\.?\s+/gi, "kabupaten "],
  [/\bjakpus\b/gi, "kota jakarta pusat"],
  [/\bjakut\b/gi, "kota jakarta utara"],
  [/\bjakbar\b/gi, "kota jakarta barat"],
  [/\bjaksel\b/gi, "kota jakarta selatan"],
  [/\bjaktim\b/gi, "kota jakarta timur"],
  [/\btangsel\b/gi, "kota tangerang selatan"],
  [/\bjabar\b/gi, "jawa barat"],
  [/\bjateng\b/gi, "jawa tengah"],
  [/\bjatim\b/gi, "jawa timur"],
  [/\bdiy\b/gi, "daerah istimewa yogyakarta"],
  [/\bjogja\b/gi, "yogyakarta"],
  [/\byogya\b/gi, "yogyakarta"],
  [/\bsumut\b/gi, "sumatera utara"],
  [/\bsumsel\b/gi, "sumatera selatan"],
  [/\bsumbar\b/gi, "sumatera barat"],
  [/\bsulsel\b/gi, "sulawesi selatan"],
  [/\bsulut\b/gi, "sulawesi utara"],
  [/\bkaltim\b/gi, "kalimantan timur"],
  [/\bkalbar\b/gi, "kalimantan barat"],
  [/\bkalsel\b/gi, "kalimantan selatan"],
  [/\bkec\.?\s+/gi, ""],
  [/\bprov\.?\s+/gi, ""],
];

export function formatRegencyCompactName(name: string): string {
  return name.replace(/^Kabupaten\s+/i, "Kab. ");
}

export function formatStandardLocationLabel(parts: {
  districtName?: string | null;
  regencyName?: string | null;
  provinceName?: string | null;
  compactRegency?: boolean;
}): string {
  const regencyDisplay = parts.regencyName
    ? parts.compactRegency !== false
      ? formatRegencyCompactName(parts.regencyName)
      : parts.regencyName
    : null;
  return [
    parts.districtName ? `Kec. ${parts.districtName}` : null,
    regencyDisplay,
    parts.provinceName ?? null,
  ]
    .filter((v): v is string => Boolean(v))
    .join(", ");
}

function normalizeQueryString(raw: string): string {
  let text = raw.toLowerCase().replace(/[,/;|]+/g, " ").replace(/\s+/g, " ").trim();
  for (const [pattern, replacement] of ABBREVIATION_MAP) {
    text = text.replace(pattern, replacement);
  }
  return text.replace(/\s+/g, " ").trim();
}

export async function getProvinces(search?: string) {
  const q = search?.trim();
  return prisma.province.findMany({
    where: q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { code: { startsWith: q } },
          ],
        }
      : undefined,
    orderBy: { name: "asc" },
    select: {
      id: true,
      code: true,
      name: true,
      slug: true,
    },
  });
}

export async function getRegencies(params: {
  provinceId?: string;
  provinceCode?: string;
  search?: string;
}) {
  const q = params.search?.trim();
  return prisma.regency.findMany({
    where: {
      ...(params.provinceId ? { provinceId: params.provinceId } : {}),
      ...(params.provinceCode
        ? { province: { code: params.provinceCode } }
        : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { code: { startsWith: q } },
            ],
          }
        : {}),
    },
    orderBy: { name: "asc" },
    take: q && !params.provinceId && !params.provinceCode ? 50 : undefined,
    select: {
      id: true,
      code: true,
      provinceId: true,
      type: true,
      name: true,
      slug: true,
    },
  });
}

export async function getDistricts(params: {
  regencyId?: string;
  regencyCode?: string;
  search?: string;
}) {
  const q = params.search?.trim();
  return prisma.district.findMany({
    where: {
      ...(params.regencyId ? { regencyId: params.regencyId } : {}),
      ...(params.regencyCode ? { regency: { code: params.regencyCode } } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { code: { startsWith: q } },
            ],
          }
        : {}),
    },
    orderBy: { name: "asc" },
    take: q && !params.regencyId && !params.regencyCode ? 50 : undefined,
    select: {
      id: true,
      code: true,
      regencyId: true,
      name: true,
    },
  });
}

/**
 * Fast cross-level location autocomplete supporting single keywords ("Bandung"),
 * abbreviations ("jaksel", "kab. bandung", "jabar"), and multi-token queries ("bandung jawa barat").
 */
export async function searchLocationsAutocomplete(params: {
  query?: string;
  includeDistricts?: boolean;
  limit?: number;
}): Promise<LocationSuggestion[]> {
  const limit = Math.min(Math.max(params.limit ?? 20, 1), 25);
  const raw = params.query?.trim() ?? "";
  const normalized = normalizeQueryString(raw);

  // When query is empty (on initial focus), show major kota + top provinces from DB
  if (!normalized) {
    const [majorCities, provinces] = await Promise.all([
      prisma.regency.findMany({
        where: {
          code: {
            in: [
              "31.71", // Jakarta Pusat
              "31.74", // Jakarta Selatan
              "32.73", // Kota Bandung
              "32.75", // Kota Bekasi
              "36.71", // Kota Tangerang
              "33.74", // Kota Semarang
              "35.78", // Kota Surabaya
              "12.71", // Kota Medan
              "51.71", // Kota Denpasar
              "73.71", // Kota Makassar
            ],
          },
        },
        include: { province: { select: { id: true, name: true } } },
        orderBy: { name: "asc" },
      }),
      prisma.province.findMany({
        take: 6,
        orderBy: { name: "asc" },
        select: { id: true, code: true, name: true },
      }),
    ]);

    const citySuggestions: LocationSuggestion[] = majorCities.map((r) => {
      const compact = formatRegencyCompactName(r.name);
      return {
        key: `regency:${r.id}`,
        level: "regency",
        provinceId: r.province.id,
        regencyId: r.id,
        districtId: null,
        provinceName: r.province.name,
        regencyName: compact,
        districtName: null,
        label: `${compact}, ${r.province.name}`,
        shortLabel: compact,
        code: r.code,
      };
    });

    const provinceSuggestions: LocationSuggestion[] = provinces.map((p) => ({
      key: `province:${p.id}`,
      level: "province",
      provinceId: p.id,
      regencyId: null,
      districtId: null,
      provinceName: p.name,
      regencyName: null,
      districtName: null,
      label: p.name,
      shortLabel: p.name,
      code: p.code,
    }));

    return [...citySuggestions, ...provinceSuggestions].slice(0, limit);
  }

  const tokens = normalized.split(" ").filter((t) => t.length >= 2);
  const tokenFilterRegency =
    tokens.length > 0
      ? {
          AND: tokens.map((token) => ({
            OR: [
              { name: { contains: token, mode: "insensitive" as const } },
              {
                province: {
                  name: { contains: token, mode: "insensitive" as const },
                },
              },
            ],
          })),
        }
      : { name: { contains: normalized, mode: "insensitive" as const } };

  const tokenFilterProvince =
    tokens.length > 0
      ? {
          AND: tokens.map((token) => ({
            name: { contains: token, mode: "insensitive" as const },
          })),
        }
      : { name: { contains: normalized, mode: "insensitive" as const } };

  const shouldQueryDistricts = Boolean(
    params.includeDistricts && normalized.length >= 3
  );

  const tokenFilterDistrict =
    tokens.length > 0
      ? {
          AND: tokens.map((token) => ({
            OR: [
              { name: { contains: token, mode: "insensitive" as const } },
              {
                regency: {
                  name: { contains: token, mode: "insensitive" as const },
                },
              },
              {
                regency: {
                  province: {
                    name: { contains: token, mode: "insensitive" as const },
                  },
                },
              },
            ],
          })),
        }
      : { name: { contains: normalized, mode: "insensitive" as const } };

  const [regencies, provinces, districts] = await Promise.all([
    prisma.regency.findMany({
      where: tokenFilterRegency,
      take: limit,
      orderBy: [{ type: "desc" }, { name: "asc" }], // KOTA first, then KABUPATEN
      include: {
        province: { select: { id: true, name: true } },
      },
    }),
    prisma.province.findMany({
      where: tokenFilterProvince,
      take: 6,
      orderBy: { name: "asc" },
      select: { id: true, code: true, name: true },
    }),
    shouldQueryDistricts
      ? prisma.district.findMany({
          where: tokenFilterDistrict,
          take: 8,
          orderBy: { name: "asc" },
          include: {
            regency: {
              select: {
                id: true,
                name: true,
                province: { select: { id: true, name: true } },
              },
            },
          },
        })
      : Promise.resolve([]),
  ]);

  // Rank regencies so direct city/regency name matches appear above province-wide matches
  const rankedRegencies = [...regencies].sort((a, b) => {
    const aName = a.name.toLowerCase();
    const bName = b.name.toLowerCase();
    const aExact = aName.includes(normalized) ? 0 : 1;
    const bExact = bName.includes(normalized) ? 0 : 1;
    if (aExact !== bExact) return aExact - bExact;
    return aName.localeCompare(bName);
  });

  const regencySuggestions: LocationSuggestion[] = rankedRegencies.map((r) => {
    const compact = formatRegencyCompactName(r.name);
    return {
      key: `regency:${r.id}`,
      level: "regency",
      provinceId: r.province.id,
      regencyId: r.id,
      districtId: null,
      provinceName: r.province.name,
      regencyName: compact,
      districtName: null,
      label: `${compact}, ${r.province.name}`,
      shortLabel: compact,
      code: r.code,
    };
  });

  const provinceSuggestions: LocationSuggestion[] = provinces.map((p) => ({
    key: `province:${p.id}`,
    level: "province",
    provinceId: p.id,
    regencyId: null,
    districtId: null,
    provinceName: p.name,
    regencyName: null,
    districtName: null,
    label: p.name,
    shortLabel: p.name,
    code: p.code,
  }));

  const districtSuggestions: LocationSuggestion[] = districts.map((d) => {
    const compactRegency = formatRegencyCompactName(d.regency.name);
    return {
      key: `district:${d.id}`,
      level: "district",
      provinceId: d.regency.province.id,
      regencyId: d.regency.id,
      districtId: d.id,
      provinceName: d.regency.province.name,
      regencyName: compactRegency,
      districtName: d.name,
      label: `Kec. ${d.name}, ${compactRegency}, ${d.regency.province.name}`,
      shortLabel: `Kec. ${d.name}, ${compactRegency}`,
      code: d.code,
    };
  });

  const merged: LocationSuggestion[] = [];
  const seenKeys = new Set<string>();

  for (const item of [
    ...provinceSuggestions.filter((p) =>
      p.provinceName.toLowerCase().startsWith(normalized)
    ),
    ...regencySuggestions,
    ...districtSuggestions,
    ...provinceSuggestions,
  ]) {
    if (seenKeys.has(item.key)) continue;
    seenKeys.add(item.key);
    merged.push(item);
    if (merged.length >= limit) break;
  }

  return merged;
}

/**
 * Resolves valid Province/Regency/District IDs from PostgreSQL and builds
 * a human-readable Indonesian location label (e.g. "Kec. Antapani, Kota Bandung, Jawa Barat").
 */
export async function resolveRegionSelection(input: LocationInputRef): Promise<{
  provinceId: string | null;
  regencyId: string | null;
  districtId: string | null;
  locationLabel: string | null;
}> {
  const [province, regency, district] = await Promise.all([
    input.provinceId
      ? prisma.province.findUnique({
          where: { id: input.provinceId },
          select: { id: true, name: true },
        })
      : Promise.resolve(null),
    input.regencyId
      ? prisma.regency.findUnique({
          where: { id: input.regencyId },
          select: {
            id: true,
            name: true,
            provinceId: true,
            province: { select: { id: true, name: true } },
          },
        })
      : Promise.resolve(null),
    input.districtId
      ? prisma.district.findUnique({
          where: { id: input.districtId },
          select: {
            id: true,
            name: true,
            regencyId: true,
            regency: {
              select: {
                id: true,
                name: true,
                province: { select: { id: true, name: true } },
              },
            },
          },
        })
      : Promise.resolve(null),
  ]);

  const resolvedProvince =
    district?.regency.province ?? regency?.province ?? province ?? null;
  const resolvedRegency = district?.regency ?? regency ?? null;
  const resolvedDistrict = district ?? null;

  const label = formatStandardLocationLabel({
    districtName: resolvedDistrict?.name,
    regencyName: resolvedRegency?.name,
    provinceName: resolvedProvince?.name,
    compactRegency: false,
  });

  return {
    provinceId: resolvedProvince?.id ?? null,
    regencyId: resolvedRegency?.id ?? null,
    districtId: resolvedDistrict?.id ?? null,
    locationLabel: label || null,
  };
}

/**
 * Resolves and deduplicates an array of multi-location selections against master PostgreSQL regions.
 */
export async function resolveLocationSelectionList(
  inputs: LocationInputRef[] | undefined
): Promise<
  Array<{
    provinceId: string;
    regencyId: string | null;
    districtId: string | null;
    label: string;
  }>
> {
  if (!inputs || inputs.length === 0) return [];

  const resolved = await Promise.all(
    inputs.map((item) => resolveRegionSelection(item))
  );
  const seen = new Set<string>();
  const valid: Array<{
    provinceId: string;
    regencyId: string | null;
    districtId: string | null;
    label: string;
  }> = [];

  for (const r of resolved) {
    if (!r.provinceId) continue;
    const dedupKey = `${r.provinceId}:${r.regencyId ?? ""}:${r.districtId ?? ""}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);
    valid.push({
      provinceId: r.provinceId,
      regencyId: r.regencyId,
      districtId: r.districtId,
      label: r.locationLabel || "Indonesia",
    });
  }

  return valid;
}

type RegionCatalogCache = {
  provinces: Array<{ id: string; name: string; lower: string }>;
  regencies: Array<{
    id: string;
    provinceId: string;
    provinceName: string;
    name: string;
    lower: string;
    bareLower: string;
    type: "KABUPATEN" | "KOTA";
  }>;
  loadedAt: number;
};

let regionCatalogCache: RegionCatalogCache | null = null;
const CATALOG_TTL_MS = 10 * 60 * 1000;

async function getRegionCatalog(): Promise<RegionCatalogCache> {
  if (
    regionCatalogCache &&
    Date.now() - regionCatalogCache.loadedAt < CATALOG_TTL_MS
  ) {
    return regionCatalogCache;
  }

  const [provinces, regencies] = await Promise.all([
    prisma.province.findMany({ select: { id: true, name: true } }),
    prisma.regency.findMany({
      select: {
        id: true,
        provinceId: true,
        name: true,
        type: true,
        province: { select: { name: true } },
      },
    }),
  ]);

  regionCatalogCache = {
    provinces: provinces.map((p) => ({
      id: p.id,
      name: p.name,
      lower: p.name.toLowerCase(),
    })),
    regencies: regencies
      .map((r) => ({
        id: r.id,
        provinceId: r.provinceId,
        provinceName: r.province.name,
        name: r.name,
        lower: r.name.toLowerCase(),
        bareLower: r.name.replace(/^(Kota|Kabupaten)\s+/i, "").toLowerCase(),
        type: r.type,
      }))
      // Sort longest name first so "Kabupaten Bandung Barat" matches before "Bandung"
      .sort((a, b) => b.lower.length - a.lower.length),
    loadedAt: Date.now(),
  };

  return regionCatalogCache;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Matches free-text Indonesian location strings (legacy addresses, KTP OCR domicile,
 * or WhatsApp greeting messages) against PostgreSQL master Province/Regency/District records.
 */
export async function matchIndonesianRegionFromText(rawText?: string | null): Promise<{
  provinceId: string | null;
  regencyId: string | null;
  districtId: string | null;
  locationLabel: string | null;
} | null> {
  if (!rawText || !rawText.trim()) return null;

  // Strip campaign codes like #SATPAM-BDG before matching text
  const cleaned = rawText.replace(/#[A-Za-z0-9_-]+/g, " ").trim();
  const normalized = normalizeQueryString(cleaned);
  if (!normalized || normalized.length < 3) return null;

  const catalog = await getRegionCatalog();
  const segments = cleaned
    .split(/[,/;|\-]+/)
    .map((s) => normalizeQueryString(s))
    .filter((s) => s.length >= 3);

  let matchedRegency: (typeof catalog.regencies)[number] | null = null;

  // 1. Try explicit full-name match first ("kota bandung", "kabupaten bekasi")
  for (const reg of catalog.regencies) {
    const pattern = new RegExp(`(?:^|\\s)${escapeRegex(reg.lower)}(?:$|\\s)`);
    if (pattern.test(normalized)) {
      matchedRegency = reg;
      break;
    }
  }

  // 2. Fallback to bare regency name ("bandung barat", "cimahi", "surabaya"), favoring KOTA when ambiguous
  if (!matchedRegency) {
    const sortedByBareLen = [...catalog.regencies].sort((a, b) => {
      if (b.bareLower.length !== a.bareLower.length) {
        return b.bareLower.length - a.bareLower.length;
      }
      if (a.type !== b.type) {
        return a.type === "KOTA" ? -1 : 1;
      }
      return 0;
    });

    for (const reg of sortedByBareLen) {
      if (reg.bareLower.length < 4) continue;
      const pattern = new RegExp(`(?:^|\\s)${escapeRegex(reg.bareLower)}(?:$|\\s)`);
      if (pattern.test(normalized)) {
        matchedRegency = reg;
        break;
      }
    }
  }

  // 3. Try matching District inside the matched regency when comma-separated (e.g. "Antapani, Kota Bandung")
  let matchedDistrict: { id: string; name: string } | null = null;
  if (matchedRegency && segments.length >= 2) {
    const candidateDistrictSegment = segments[0];
    if (
      candidateDistrictSegment &&
      candidateDistrictSegment !== matchedRegency.lower &&
      candidateDistrictSegment !== matchedRegency.bareLower
    ) {
      const district = await prisma.district.findFirst({
        where: {
          regencyId: matchedRegency.id,
          name: { equals: candidateDistrictSegment, mode: "insensitive" },
        },
        select: { id: true, name: true },
      });
      if (district) {
        matchedDistrict = district;
      }
    }
  }

  if (matchedRegency) {
    return {
      provinceId: matchedRegency.provinceId,
      regencyId: matchedRegency.id,
      districtId: matchedDistrict?.id ?? null,
      locationLabel: formatStandardLocationLabel({
        districtName: matchedDistrict?.name,
        regencyName: matchedRegency.name,
        provinceName: matchedRegency.provinceName,
        compactRegency: false,
      }),
    };
  }

  // 4. Finally check province match
  const matchedProvince = [...catalog.provinces]
    .sort((a, b) => b.lower.length - a.lower.length)
    .find((p) => {
      const pattern = new RegExp(`(?:^|\\s)${escapeRegex(p.lower)}(?:$|\\s)`);
      return pattern.test(normalized);
    });

  if (matchedProvince) {
    return {
      provinceId: matchedProvince.id,
      regencyId: null,
      districtId: null,
      locationLabel: matchedProvince.name,
    };
  }

  return null;
}

/**
 * Evaluates location fit between a candidate (domicile + preferred placement areas)
 * and a target job project (primary + multi-location placements).
 */
export function computeCandidateLocationMatch(
  candidate: {
    domicileProvinceId?: string | null;
    domicileRegencyId?: string | null;
    preferredLocations?: Array<{
      provinceId: string;
      regencyId?: string | null;
    }>;
  },
  project: {
    provinceId?: string | null;
    regencyId?: string | null;
    placementLocations?: Array<{
      provinceId: string;
      regencyId?: string | null;
    }>;
  } | null
): LocationMatchResult {
  if (!project) {
    return { status: "UNSET", label: "Pilih Proyek Target", matchedBy: null };
  }

  const targetAreas: Array<{ provinceId: string; regencyId: string | null }> = [];
  if (project.provinceId) {
    targetAreas.push({
      provinceId: project.provinceId,
      regencyId: project.regencyId ?? null,
    });
  }
  for (const loc of project.placementLocations ?? []) {
    targetAreas.push({
      provinceId: loc.provinceId,
      regencyId: loc.regencyId ?? null,
    });
  }

  if (targetAreas.length === 0) {
    return { status: "UNSET", label: "Lokasi Proyek Bebas", matchedBy: null };
  }

  const candidateAreas: Array<{
    provinceId: string;
    regencyId: string | null;
    source: "domicile" | "preference";
  }> = [];

  if (candidate.domicileProvinceId) {
    candidateAreas.push({
      provinceId: candidate.domicileProvinceId,
      regencyId: candidate.domicileRegencyId ?? null,
      source: "domicile",
    });
  }
  for (const pref of candidate.preferredLocations ?? []) {
    candidateAreas.push({
      provinceId: pref.provinceId,
      regencyId: pref.regencyId ?? null,
      source: "preference",
    });
  }

  if (candidateAreas.length === 0) {
    return { status: "NONE", label: "Domisili Belum Diisi", matchedBy: null };
  }

  for (const cArea of candidateAreas) {
    for (const tArea of targetAreas) {
      if (
        tArea.regencyId &&
        cArea.regencyId &&
        tArea.regencyId === cArea.regencyId
      ) {
        return {
          status: "EXACT",
          label:
            cArea.source === "preference"
              ? "Bersedia di Kota Ini"
              : "Kota Domisili Cocok",
          matchedBy: cArea.source,
        };
      }
      if (!tArea.regencyId && tArea.provinceId === cArea.provinceId) {
        return {
          status: "EXACT",
          label:
            cArea.source === "preference"
              ? "Bersedia di Provinsi Ini"
              : "Wilayah Cocok",
          matchedBy: cArea.source,
        };
      }
    }
  }

  for (const cArea of candidateAreas) {
    for (const tArea of targetAreas) {
      if (tArea.provinceId === cArea.provinceId) {
        return {
          status: "PROVINCE",
          label: "Satu Provinsi",
          matchedBy: cArea.source,
        };
      }
    }
  }

  return { status: "NONE", label: "Luar Wilayah Proyek", matchedBy: null };
}
