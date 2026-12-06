"use client";

import React, { useState } from "react";
import { detectCarBrand } from "@/lib/vehicles/car-brands";

export interface CarBrandLogoProps {
  carName: string;
  size?: "xs" | "sm" | "md" | "lg";
  surface?: "auto" | "dark" | "light";
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<CarBrandLogoProps["size"]>, string> = {
  xs: "w-[22px] h-[18px]",
  sm: "w-[26px] h-[22px]",
  md: "w-[34px] h-[26px]",
  lg: "w-[40px] h-[30px]",
};

export const CarBrandLogo = React.memo(function CarBrandLogo({
  carName,
  size = "sm",
  surface = "auto",
  className = "",
}: CarBrandLogoProps) {
  const brand = detectCarBrand(carName);
  const [imgFailed, setImgFailed] = useState(false);

  const showOfficialLogo = Boolean(brand.logoPath && !imgFailed);

  // Dark-monochrome emblems (Audi, Kia, Toyota, VW, Nissan, Renault, Volvo, Skoda, Citroen)
  // invert cleanly to crisp light-silver on dark surfaces while staying 100% transparent.
  const imgThemeFilter = brand.invertOnDark
    ? surface === "dark"
      ? "brightness-0 invert opacity-95"
      : surface === "light"
      ? ""
      : "[html[data-ax-mode='dark']_&]:brightness-0 [html[data-ax-mode='dark']_&]:invert [html[data-ax-mode='dark']_&]:opacity-95"
    : "";

  const fallbackStrokeClass =
    surface === "dark"
      ? "text-[#E6E4DD]"
      : surface === "light"
      ? "text-[#3F3E3A]"
      : "text-[var(--ink-secondary)]";

  return (
    <span
      title={brand.displayName}
      aria-label={`${brand.displayName} logo`}
      data-car-brand={brand.id}
      className={`inline-flex items-center justify-center shrink-0 select-none bg-transparent ${SIZE_CLASSES[size]} ${className}`}
    >
      {showOfficialLogo ? (
        <img
          src={brand.logoPath!}
          alt={`${brand.displayName} official logo`}
          loading="lazy"
          decoding="async"
          onError={() => setImgFailed(true)}
          className={`max-w-full max-h-full w-auto h-auto object-contain ${imgThemeFilter}`}
        />
      ) : (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className={`w-full h-full ${fallbackStrokeClass}`}
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="9.2" stroke="currentColor" strokeWidth="1.9" />
          <circle cx="12" cy="12" r="2.2" stroke="currentColor" strokeWidth="1.7" />
          <path
            d="M3.2 10.5H9.8M14.2 10.5H20.8M12 14.2V20.8"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      )}
    </span>
  );
});
