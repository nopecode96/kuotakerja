"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Loader2, MapPin, Search, X } from "lucide-react";

export type LocationLevel = "province" | "regency" | "district";

export type LocationOptionValue = {
  key?: string;
  level?: LocationLevel;
  provinceId: string;
  regencyId: string | null;
  districtId: string | null;
  label: string;
  shortLabel?: string;
  provinceName?: string;
  regencyName?: string | null;
  districtName?: string | null;
  code?: string;
};

type LocationAutocompleteBaseProps = {
  id?: string;
  label?: string;
  placeholder?: string;
  helperText?: string;
  includeDistricts?: boolean;
  disabled?: boolean;
  required?: boolean;
  className?: string;
};

type SingleLocationAutocompleteProps = LocationAutocompleteBaseProps & {
  multiple?: false;
  value: LocationOptionValue | null;
  onChange: (next: LocationOptionValue | null) => void;
};

type MultiLocationAutocompleteProps = LocationAutocompleteBaseProps & {
  multiple: true;
  values: LocationOptionValue[];
  onChange: (next: LocationOptionValue[]) => void;
  maxItems?: number;
};

export type LocationAutocompleteProps =
  | SingleLocationAutocompleteProps
  | MultiLocationAutocompleteProps;

const LEVEL_BADGE: Record<LocationLevel, { label: string; cls: string }> = {
  regency: {
    label: "Kota / Kab",
    cls: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  province: {
    label: "Provinsi",
    cls: "bg-teal-50 text-teal-800 border-teal-200",
  },
  district: {
    label: "Kecamatan",
    cls: "bg-amber-50 text-amber-800 border-amber-200",
  },
};

function makeSelectionKey(item: {
  provinceId: string;
  regencyId: string | null;
  districtId: string | null;
}): string {
  return `${item.provinceId}:${item.regencyId ?? ""}:${item.districtId ?? ""}`;
}

export function LocationAutocomplete(props: LocationAutocompleteProps) {
  const {
    id,
    label,
    placeholder = "Ketik nama kota, kabupaten, atau provinsi...",
    helperText,
    includeDistricts = false,
    disabled = false,
    required = false,
    className = "",
  } = props;

  const isMulti = props.multiple === true;
  const singleValue = !isMulti ? props.value : null;
  const multiValues = isMulti ? props.values : [];
  const maxItems = isMulti ? (props.maxItems ?? 10) : 1;

  const generatedId = useId();
  const inputId = id ?? generatedId;
  const listboxId = `${inputId}-listbox`;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [query, setQuery] = useState(
    !isMulti && singleValue ? singleValue.label : ""
  );
  const [prevSingleLabel, setPrevSingleLabel] = useState(
    !isMulti && singleValue ? singleValue.label : ""
  );

  // Sync displayed input text when single controlled value changes externally
  const currentSingleLabel = !isMulti && singleValue ? singleValue.label : "";
  if (currentSingleLabel !== prevSingleLabel) {
    setPrevSingleLabel(currentSingleLabel);
    setQuery(currentSingleLabel);
  }

  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [options, setOptions] = useState<LocationOptionValue[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
        setActiveIndex(-1);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  // Debounced fetch to /api/regions?mode=autocomplete
  useEffect(() => {
    if (!isOpen || disabled) return;

    const searchText =
      !isMulti && singleValue && query === singleValue.label ? "" : query.trim();

    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          mode: "autocomplete",
          limit: "20",
        });
        if (searchText) params.set("q", searchText);
        if (includeDistricts) params.set("includeDistricts", "true");

        const res = await fetch(`/api/regions?${params.toString()}`);
        if (!res.ok) return;
        const data = (await res.json()) as {
          items?: Array<LocationOptionValue & { level: LocationLevel }>;
        };
        if (!cancelled && Array.isArray(data.items)) {
          setOptions(data.items);
          setActiveIndex(data.items.length > 0 ? 0 : -1);
        }
      } catch {
        if (!cancelled) {
          setOptions([]);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, isOpen, disabled, includeDistricts, isMulti, singleValue]);

  function handleSelect(option: LocationOptionValue) {
    if (isMulti) {
      const targetKey = makeSelectionKey(option);
      const alreadyExists = multiValues.some(
        (item) => makeSelectionKey(item) === targetKey
      );
      if (!alreadyExists && multiValues.length < maxItems) {
        props.onChange([...multiValues, option]);
      }
      setQuery("");
      setIsOpen(false);
      setActiveIndex(-1);
      inputRef.current?.focus();
    } else {
      props.onChange(option);
      setQuery(option.label);
      setPrevSingleLabel(option.label);
      setIsOpen(false);
      setActiveIndex(-1);
    }
  }

  function handleClearSingle() {
    if (isMulti) return;
    props.onChange(null);
    setQuery("");
    setPrevSingleLabel("");
    setOptions([]);
    inputRef.current?.focus();
  }

  function handleRemoveMulti(targetKey: string) {
    if (!isMulti) return;
    props.onChange(
      multiValues.filter((item) => makeSelectionKey(item) !== targetKey)
    );
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (disabled) return;

    if (!isOpen && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      setIsOpen(true);
      return;
    }

    if (!isOpen) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) =>
        options.length === 0 ? -1 : (prev + 1) % options.length
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) =>
        options.length === 0
          ? -1
          : prev <= 0
            ? options.length - 1
            : prev - 1
      );
    } else if (e.key === "Enter") {
      if (activeIndex >= 0 && activeIndex < options.length) {
        e.preventDefault();
        handleSelect(options[activeIndex]);
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      setIsOpen(false);
      setActiveIndex(-1);
    }
  }

  const selectedKeys = isMulti
    ? new Set(multiValues.map((v) => makeSelectionKey(v)))
    : new Set(singleValue ? [makeSelectionKey(singleValue)] : []);

  return (
    <div ref={containerRef} className={`relative space-y-1.5 ${className}`}>
      {label && (
        <label
          htmlFor={inputId}
          className="block text-xs font-semibold text-slate-700"
        >
          {label} {required && <span className="text-rose-600">*</span>}
        </label>
      )}

      {isMulti && multiValues.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pb-1">
          {multiValues.map((item) => {
            const key = makeSelectionKey(item);
            return (
              <span
                key={key}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 pl-3 pr-1.5 py-1 text-xs font-medium text-emerald-900 max-w-full"
              >
                <MapPin className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                <span className="truncate">{item.label}</span>
                {!disabled && (
                  <button
                    type="button"
                    onClick={() => handleRemoveMulti(key)}
                    aria-label={`Hapus lokasi ${item.label}`}
                    className="inline-flex h-6 w-6 items-center justify-center rounded-full text-emerald-700 hover:bg-emerald-200/70"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </span>
            );
          })}
        </div>
      )}

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={
            isOpen && activeIndex >= 0
              ? `${listboxId}-opt-${activeIndex}`
              : undefined
          }
          disabled={disabled}
          value={query}
          placeholder={
            isMulti && multiValues.length >= maxItems
              ? `Maksimal ${maxItems} lokasi tercapai`
              : placeholder
          }
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            const val = e.target.value;
            setQuery(val);
            setIsOpen(true);
            if (!isMulti && singleValue && val !== singleValue.label) {
              props.onChange(null);
            }
          }}
          onKeyDown={handleKeyDown}
          className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white pl-9 pr-11 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50 disabled:text-slate-400"
        />

        {(query || (!isMulti && singleValue)) && !disabled && (
          <button
            type="button"
            onClick={() => {
              if (isMulti) {
                setQuery("");
                inputRef.current?.focus();
              } else {
                handleClearSingle();
              }
            }}
            aria-label="Hapus pencarian lokasi"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
            ) : (
              <X className="h-4 w-4" />
            )}
          </button>
        )}

        {!query && loading && (
          <Loader2 className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-emerald-600" />
        )}
      </div>

      {helperText && (
        <p className="text-[11px] text-slate-500">{helperText}</p>
      )}

      {isOpen && (
        <ul
          id={listboxId}
          role="listbox"
          className="absolute left-0 right-0 top-full z-50 mt-1 max-h-64 w-full overflow-y-auto overscroll-contain rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg"
        >
          {loading && options.length === 0 ? (
            <li className="flex items-center gap-2 px-3 py-3 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
              <span>Mencari wilayah Indonesia...</span>
            </li>
          ) : options.length === 0 ? (
            <li className="px-3 py-3 text-xs text-slate-500">
              Wilayah tidak ditemukan. Coba ketik nama kota atau provinsi, misal{" "}
              <span className="font-semibold text-slate-700">Bandung</span>,{" "}
              <span className="font-semibold text-slate-700">Surabaya</span>, atau{" "}
              <span className="font-semibold text-slate-700">Jawa Barat</span>.
            </li>
          ) : (
            options.map((opt, idx) => {
              const optKey = makeSelectionKey(opt);
              const isSelected = selectedKeys.has(optKey);
              const isHighlighted = idx === activeIndex;
              const badge = opt.level ? LEVEL_BADGE[opt.level] : LEVEL_BADGE.regency;

              return (
                <li
                  key={opt.key ?? optKey}
                  id={`${listboxId}-opt-${idx}`}
                  role="option"
                  aria-selected={isSelected}
                  onMouseDown={(e) => {
                    // Prevent input blur before selection completes on mobile/desktop
                    e.preventDefault();
                    handleSelect(opt);
                  }}
                  onMouseEnter={() => setActiveIndex(idx)}
                  className={`flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                    isHighlighted
                      ? "bg-emerald-50 text-emerald-950"
                      : isSelected
                        ? "bg-slate-50 text-slate-900 font-medium"
                        : "text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <MapPin className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span className="truncate">{opt.label}</span>
                  </span>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badge.cls}`}
                  >
                    {badge.label}
                  </span>
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
