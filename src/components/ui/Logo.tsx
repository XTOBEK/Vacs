import React from "react";
import { cn } from "../../lib/utils";

interface LogoProps {
  className?: string;
  size?: "xs" | "sm" | "md" | "lg";
  inverted?: boolean;
  showWordmark?: boolean;
  subtitle?: string;
  customUrl?: string;
}

export default function Logo({
  className,
  size = "md",
  inverted = false,
  showWordmark = false,
  subtitle = "Caregivers Solutions",
  customUrl,
}: LogoProps) {
  const emblemSizes = {
    xs: "w-8 h-8",
    sm: "w-10 h-10",
    md: "w-12 h-12",
    lg: "w-16 h-16",
  };

  const titleSizes = {
    xs: "text-sm",
    sm: "text-base",
    md: "text-lg",
    lg: "text-xl",
  };

  const subtitleSizes = {
    xs: "text-[11px]",
    sm: "text-xs",
    md: "text-xs",
    lg: "text-sm",
  };

  const imgSrc = customUrl || "/assets/vacs-emblem.png";

  return (
    <div className={cn("inline-flex items-center gap-2.5 shrink-0", className)}>
      <div
        className={cn(
          "relative rounded-full flex items-center justify-center shrink-0 overflow-hidden",
          emblemSizes[size],
          inverted ? "bg-white p-0.5 shadow-sm ring-1 ring-[#CEA663]/40" : "bg-transparent"
        )}
      >
        <img
          src={imgSrc}
          alt="Visiting Angels Caregivers Solutions emblem"
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain select-none"
        />
      </div>

      {showWordmark && (
        <div className="flex flex-col leading-tight min-w-0">
          <span
            className={cn(
              "font-extrabold tracking-tight uppercase whitespace-nowrap",
              titleSizes[size],
              inverted ? "text-white" : "text-[#212E61]"
            )}
          >
            Visiting Angels<sup className="text-[0.55em] font-semibold ml-0.5">®</sup>
          </span>
          {subtitle && (
            <span
              className={cn(
                "font-semibold tracking-normal whitespace-nowrap",
                subtitleSizes[size],
                inverted ? "text-[#CEA663]" : "text-[#86602B]"
              )}
            >
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
