import { NextRequest, NextResponse } from "next/server";
import {
  getDistricts,
  getProvinces,
  getRegencies,
  searchLocationsAutocomplete,
} from "@/lib/regions";

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const mode = sp.get("mode");
  const q = sp.get("q") || undefined;

  if (mode === "autocomplete") {
    const includeDistricts = sp.get("includeDistricts") === "true";
    const parsedLimit = Number(sp.get("limit") || "20");
    const limit = Number.isFinite(parsedLimit) ? parsedLimit : 20;

    const items = await searchLocationsAutocomplete({
      query: q,
      includeDistricts,
      limit,
    });
    return NextResponse.json({ mode: "autocomplete", items });
  }

  const level = sp.get("level") || "provinces";

  if (level === "provinces") {
    const items = await getProvinces(q);
    return NextResponse.json({ level: "provinces", items });
  }

  if (level === "regencies") {
    const provinceId = sp.get("provinceId") || undefined;
    const provinceCode = sp.get("provinceCode") || undefined;
    if (!provinceId && !provinceCode && !q) {
      return NextResponse.json(
        { error: "Parameter provinceId, provinceCode, atau q wajib diisi." },
        { status: 400 }
      );
    }
    const items = await getRegencies({ provinceId, provinceCode, search: q });
    return NextResponse.json({ level: "regencies", items });
  }

  if (level === "districts") {
    const regencyId = sp.get("regencyId") || undefined;
    const regencyCode = sp.get("regencyCode") || undefined;
    if (!regencyId && !regencyCode && !q) {
      return NextResponse.json(
        { error: "Parameter regencyId, regencyCode, atau q wajib diisi." },
        { status: 400 }
      );
    }
    const items = await getDistricts({ regencyId, regencyCode, search: q });
    return NextResponse.json({ level: "districts", items });
  }

  return NextResponse.json(
    { error: "Parameter level harus provinces, regencies, atau districts." },
    { status: 400 }
  );
}
