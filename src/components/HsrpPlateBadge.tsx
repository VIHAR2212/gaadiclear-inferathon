"use client";

import React from "react";
import { normalizeIndianPlate, parseFlexibleIndianPlate } from "@/lib/rto/kundli";

interface HsrpPlateBadgeProps {
  registrationNumber: string;
  size?: "sm" | "md";
  format?: "compact" | "spaced";
  className?: string;
}

/**
 * Authentic Indian High Security Registration Plate (HSRP) badge:
 * Royal blue IND strip with metallic chakra hologram dot on the left,
 * crisp silver-white metallic body, and high-contrast bold monospace lettering.
 */
export const HsrpPlateBadge = React.memo(function HsrpPlateBadge({
  registrationNumber,
  size = "sm",
  format = "compact",
  className = "",
}: HsrpPlateBadgeProps) {
  const parsed = parseFlexibleIndianPlate(registrationNumber);
  const canonical = parsed.canonical || normalizeIndianPlate(registrationNumber);
  const displayPlate =
    format === "spaced" && parsed.formatted ? parsed.formatted : canonical;

  const isMd = size === "md";

  return (
    <span
      data-hsrp-plate={canonical}
      aria-label={`Indian HSRP registration plate ${canonical}`}
      className={`inline-flex items-stretch overflow-hidden rounded-[5px] border border-zinc-300/95 bg-gradient-to-b from-white via-[#F6F8FB] to-[#E5E9F0] shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_2px_8px_-2px_rgba(0,0,0,0.5)] select-none shrink-0 align-middle ${className}`}
    >
      {/* Left Royal Blue IND Strip with tiny Chakra hologram dot */}
      <span
        aria-hidden="true"
        className={`flex flex-col items-center justify-center bg-gradient-to-b from-[#1D56E0] to-[#153EA8] text-white border-r border-[#12358F]/40 ${
          isMd ? "px-1.5 py-1 gap-0.5 min-w-[20px]" : "px-1 py-0.5 gap-[1px] min-w-[16px]"
        }`}
      >
        <span
          className={`rounded-full bg-sky-200/95 ring-1 ring-white/50 shadow-[0_0_4px_rgba(186,230,253,0.9)] ${
            isMd ? "w-[6px] h-[6px]" : "w-[4.5px] h-[4.5px]"
          }`}
        />
        <span
          className={`font-sans font-extrabold tracking-tighter leading-none ${
            isMd ? "text-[7px]" : "text-[6px]"
          }`}
        >
          IND
        </span>
      </span>

      {/* High-Contrast Embossed Monospace Plate Number */}
      <span
        className={`inline-flex items-center font-mono font-bold tabular-nums text-[#0B0E14] leading-none ${
          isMd
            ? "px-2.5 py-1.5 text-sm tracking-[0.09em]"
            : "px-2 py-1 text-[11.5px] tracking-[0.06em]"
        }`}
      >
        {displayPlate}
      </span>
    </span>
  );
});
