"use client";

import { useEffect, useState } from "react";

export type RegionOption = {
  id: string;
  code: string;
  name: string;
};

export type RegionSelectionValue = {
  provinceId: string;
  regencyId: string;
  districtId: string;
};

type RegionSelectorProps = {
  initialProvinces?: RegionOption[];
  value: RegionSelectionValue;
  onChange: (
    next: RegionSelectionValue & { locationLabel: string }
  ) => void;
  showDistrict?: boolean;
  disabled?: boolean;
  labels?: {
    province?: string;
    regency?: string;
    district?: string;
  };
};

export function RegionSelector({
  initialProvinces,
  value,
  onChange,
  showDistrict = true,
  disabled = false,
  labels,
}: RegionSelectorProps) {
  const [provinces, setProvinces] = useState<RegionOption[]>(
    initialProvinces ?? []
  );
  const [regencyState, setRegencyState] = useState<{
    provinceId: string;
    items: RegionOption[];
  }>({ provinceId: "", items: [] });
  const [districtState, setDistrictState] = useState<{
    regencyId: string;
    items: RegionOption[];
  }>({ regencyId: "", items: [] });

  const regencies =
    value.provinceId && regencyState.provinceId === value.provinceId
      ? regencyState.items
      : [];
  const districts =
    showDistrict && value.regencyId && districtState.regencyId === value.regencyId
      ? districtState.items
      : [];

  const loadingRegencies = Boolean(
    value.provinceId && regencyState.provinceId !== value.provinceId
  );
  const loadingDistricts = Boolean(
    showDistrict && value.regencyId && districtState.regencyId !== value.regencyId
  );

  // Load provinces on mount if not preloaded by Server Component
  useEffect(() => {
    if (initialProvinces && initialProvinces.length > 0) return;
    let active = true;
    fetch("/api/regions?level=provinces")
      .then((r) => r.json())
      .then((data: { items?: RegionOption[] }) => {
        if (active && data.items) setProvinces(data.items);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [initialProvinces]);

  // Load regencies whenever provinceId changes
  useEffect(() => {
    const targetProvinceId = value.provinceId;
    if (!targetProvinceId) return;
    let active = true;
    fetch(
      `/api/regions?level=regencies&provinceId=${encodeURIComponent(targetProvinceId)}`
    )
      .then((r) => r.json())
      .then((data: { items?: RegionOption[] }) => {
        if (active) {
          setRegencyState({
            provinceId: targetProvinceId,
            items: data.items ?? [],
          });
        }
      })
      .catch(() => {
        if (active) {
          setRegencyState({ provinceId: targetProvinceId, items: [] });
        }
      });
    return () => {
      active = false;
    };
  }, [value.provinceId]);

  // Load districts whenever regencyId changes (if showDistrict is enabled)
  useEffect(() => {
    const targetRegencyId = value.regencyId;
    if (!showDistrict || !targetRegencyId) return;
    let active = true;
    fetch(
      `/api/regions?level=districts&regencyId=${encodeURIComponent(targetRegencyId)}`
    )
      .then((r) => r.json())
      .then((data: { items?: RegionOption[] }) => {
        if (active) {
          setDistrictState({
            regencyId: targetRegencyId,
            items: data.items ?? [],
          });
        }
      })
      .catch(() => {
        if (active) {
          setDistrictState({ regencyId: targetRegencyId, items: [] });
        }
      });
    return () => {
      active = false;
    };
  }, [showDistrict, value.regencyId]);

  function buildLabel(pId: string, rId: string, dId: string, regList = regencies, distList = districts) {
    const pName = provinces.find((p) => p.id === pId)?.name;
    const rName = regList.find((r) => r.id === rId)?.name;
    const dName = distList.find((d) => d.id === dId)?.name;
    return [dName ? `Kec. ${dName}` : null, rName, pName]
      .filter(Boolean)
      .join(", ");
  }

  function handleProvinceChange(nextProvinceId: string) {
    onChange({
      provinceId: nextProvinceId,
      regencyId: "",
      districtId: "",
      locationLabel: buildLabel(nextProvinceId, "", "", [], []),
    });
  }

  function handleRegencyChange(nextRegencyId: string) {
    onChange({
      provinceId: value.provinceId,
      regencyId: nextRegencyId,
      districtId: "",
      locationLabel: buildLabel(
        value.provinceId,
        nextRegencyId,
        "",
        regencies,
        []
      ),
    });
  }

  function handleDistrictChange(nextDistrictId: string) {
    onChange({
      provinceId: value.provinceId,
      regencyId: value.regencyId,
      districtId: nextDistrictId,
      locationLabel: buildLabel(
        value.provinceId,
        value.regencyId,
        nextDistrictId,
        regencies,
        districts
      ),
    });
  }

  return (
    <div
      className={`grid gap-3 ${showDistrict ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}
    >
      <div>
        <label className="block text-xs font-medium text-slate-700 mb-1">
          {labels?.province ?? "Provinsi"}
        </label>
        <select
          disabled={disabled}
          value={value.provinceId}
          onChange={(e) => handleProvinceChange(e.target.value)}
          className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50"
        >
          <option value="">Semua / Pilih Provinsi</option>
          {provinces.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-xs font-medium text-slate-700 mb-1">
          {labels?.regency ?? "Kota / Kabupaten"}
        </label>
        <select
          disabled={disabled || !value.provinceId || loadingRegencies}
          value={value.regencyId}
          onChange={(e) => handleRegencyChange(e.target.value)}
          className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50 disabled:text-slate-400"
        >
          <option value="">
            {loadingRegencies
              ? "Memuat kota/kabupaten..."
              : value.provinceId
                ? "Semua / Pilih Kota/Kab"
                : "Pilih provinsi dulu"}
          </option>
          {regencies.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </div>

      {showDistrict && (
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            {labels?.district ?? "Kecamatan (Opsional)"}
          </label>
          <select
            disabled={disabled || !value.regencyId || loadingDistricts}
            value={value.districtId}
            onChange={(e) => handleDistrictChange(e.target.value)}
            className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50 disabled:text-slate-400"
          >
            <option value="">
              {loadingDistricts
                ? "Memuat kecamatan..."
                : value.regencyId
                  ? "Semua / Pilih Kecamatan"
                  : "Pilih kota/kab dulu"}
            </option>
            {districts.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}
