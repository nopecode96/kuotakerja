type BrandLogoProps = {
  size?: "sm" | "md" | "lg";
  subtitle?: string;
  showText?: boolean;
  suffix?: string;
};

export function BrandMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient
          id="kuotakerja-mark-grad"
          x1="4"
          y1="4"
          x2="36"
          y2="36"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#059669" />
          <stop offset="100%" stopColor="#0D9488" />
        </linearGradient>
      </defs>
      <rect
        x="2"
        y="2"
        width="36"
        height="36"
        rx="10"
        fill="url(#kuotakerja-mark-grad)"
      />
      <rect
        x="2.75"
        y="2.75"
        width="34.5"
        height="34.5"
        rx="9.25"
        stroke="#FFFFFF"
        strokeOpacity="0.2"
        strokeWidth="1.5"
      />
      {/* Stylized K stem + verified checkmark leg */}
      <path
        d="M12 11V29"
        stroke="#FFFFFF"
        strokeWidth="3.4"
        strokeLinecap="round"
      />
      <path
        d="M22.5 11.5L13.5 20.5"
        stroke="#FFFFFF"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M13.5 20.5L19.5 27L29 14.5"
        stroke="#FFFFFF"
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Warm Amber AI Vision spark */}
      <circle cx="29.5" cy="10.5" r="2.6" fill="#FBBF24" />
    </svg>
  );
}

export function BrandLogo({
  size = "md",
  subtitle,
  showText = true,
  suffix = ".com",
}: BrandLogoProps) {
  const markSize =
    size === "sm" ? "h-7 w-7" : size === "lg" ? "h-11 w-11" : "h-9 w-9";
  const textSize =
    size === "sm" ? "text-sm" : size === "lg" ? "text-xl" : "text-base";

  return (
    <div className="inline-flex items-center gap-2.5">
      <BrandMark className={`${markSize} shrink-0 drop-shadow-xs`} />
      {showText && (
        <div className="leading-tight">
          <p className={`${textSize} font-extrabold tracking-tight text-slate-900`}>
            kuota<span className="text-emerald-700">kerja</span>
            {suffix && (
              <span className="text-teal-600 font-bold">{suffix}</span>
            )}
          </p>
          {subtitle && (
            <p className="text-[11px] font-medium text-teal-700">{subtitle}</p>
          )}
        </div>
      )}
    </div>
  );
}
