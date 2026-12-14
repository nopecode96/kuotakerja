import type { LocationMatchStatus } from "@/lib/regions";

export const LOCATION_MATCH_BADGE: Record<
  LocationMatchStatus,
  { badgeClass: string; shortPrefix: string }
> = {
  EXACT: {
    badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
    shortPrefix: "✓ ",
  },
  PROVINCE: {
    badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
    shortPrefix: "~ ",
  },
  NONE: {
    badgeClass: "border-rose-200 bg-rose-50 text-rose-700",
    shortPrefix: "",
  },
  UNSET: {
    badgeClass: "border-slate-200 bg-slate-50 text-slate-600",
    shortPrefix: "",
  },
};

export function matchesCandidateLocationFilter(
  candidate: {
    domicileProvinceId: string | null;
    domicileRegencyId: string | null;
    preferredLocations?: Array<{
      provinceId: string;
      regencyId: string | null;
    }>;
  },
  filter: {
    provinceId: string;
    regencyId: string | null;
  } | null
): boolean {
  if (!filter) return true;
  if (filter.regencyId) {
    return (
      candidate.domicileRegencyId === filter.regencyId ||
      (candidate.preferredLocations?.some(
        (pref) => pref.regencyId === filter.regencyId
      ) ??
        false)
    );
  }
  return (
    candidate.domicileProvinceId === filter.provinceId ||
    (candidate.preferredLocations?.some(
      (pref) => pref.provinceId === filter.provinceId
    ) ??
      false)
  );
}
