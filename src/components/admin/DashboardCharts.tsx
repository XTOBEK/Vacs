import React from "react";
import { Link } from "react-router-dom";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { AlertTriangle, ArrowUpRight, CheckCircle2, MinusCircle, XCircle } from "lucide-react";
import { cn } from "../../lib/utils";

export interface DonutSegment {
  label: string;
  count: number;
  color: string;
}

export function ServiceComplianceDonut({
  compliancePct,
  centerLabel = "Service Compliance",
  segments,
  loading = false,
}: {
  compliancePct: number | null;
  centerLabel?: string;
  segments: DonutSegment[];
  loading?: boolean;
}) {
  const total = segments.reduce((acc, s) => acc + Math.max(0, s.count), 0);
  const radius = 54;
  const circumference = 2 * Math.PI * radius;

  if (loading) {
    return (
      <div className="h-44 flex items-center justify-center text-xs text-[#667085]">
        Loading verified operational metrics...
      </div>
    );
  }

  let cumulativeOffset = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
        <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90" aria-label={centerLabel}>
          <circle
            cx="70"
            cy="70"
            r={radius}
            fill="none"
            stroke="#EEF2F6"
            strokeWidth="16"
          />
          {total > 0 &&
            segments.map((seg) => {
              const frac = Math.max(0, seg.count) / total;
              const dash = frac * circumference;
              const offset = cumulativeOffset;
              cumulativeOffset += dash;
              if (dash <= 0.1) return null;
              return (
                <circle
                  key={seg.label}
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="16"
                  strokeDasharray={`${dash} ${circumference}`}
                  strokeDashoffset={-offset}
                  strokeLinecap="butt"
                />
              );
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
          <span className="text-2xl font-extrabold text-[#212E61] tabular-nums leading-none">
            {compliancePct === null ? "—" : `${compliancePct}%`}
          </span>
          <span className="text-[10px] font-semibold text-[#667085] mt-1 leading-tight">
            {compliancePct === null ? "No Visits Yet" : centerLabel}
          </span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2.5">
        {segments.map((seg) => {
          const pct = total > 0 ? Math.round((seg.count / total) * 100) : 0;
          return (
            <div key={seg.label} className="flex items-center justify-between gap-3 text-sm">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: seg.color }}
                />
                <span className="text-[#263044] font-medium truncate">{seg.label}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0 tabular-nums">
                <span className="font-bold text-[#212E61]">{seg.count.toLocaleString()}</span>
                <span className="text-xs text-[#667085] w-9 text-right">({pct}%)</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function QualityScoreRing({
  scorePct,
  items,
}: {
  scorePct: number | null;
  items: { label: string; valuePct: number | null; detail?: string }[];
}) {
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const safeScore = scorePct === null ? 0 : Math.min(100, Math.max(0, scorePct));
  const dash = (safeScore / 100) * circumference;

  const toneForPct = (pct: number | null) => {
    if (pct === null) return { stroke: "#94A3B8", text: "text-[#64748B]", Icon: MinusCircle };
    if (pct >= 85) return { stroke: "#15803D", text: "text-[#15803D]", Icon: CheckCircle2 };
    if (pct >= 60) return { stroke: "#D97706", text: "text-[#B45309]", Icon: AlertTriangle };
    return { stroke: "#DC2626", text: "text-[#991B1B]", Icon: XCircle };
  };

  const overallTone = toneForPct(scorePct);

  return (
    <div className="flex flex-col sm:flex-row items-center gap-5">
      <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
        <svg viewBox="0 0 128 128" className="w-full h-full -rotate-90" aria-label="Quality Score">
          <circle
            cx="64"
            cy="64"
            r={radius}
            fill="none"
            stroke="#E6EAF0"
            strokeWidth="12"
          />
          {scorePct !== null && (
            <circle
              cx="64"
              cy="64"
              r={radius}
              fill="none"
              stroke={overallTone.stroke}
              strokeWidth="12"
              strokeDasharray={`${dash} ${circumference}`}
              strokeLinecap="round"
            />
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className={cn("text-2xl font-extrabold tabular-nums leading-none", scorePct === null ? "text-[#64748B]" : "text-[#212E61]")}>
            {scorePct === null ? "—" : `${scorePct}%`}
          </span>
          <span className="text-[10px] font-semibold text-[#667085] mt-1">
            {scorePct === null ? "No Data Yet" : "Quality Score"}
          </span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2.5">
        {items.map((item) => {
          const itemTone = toneForPct(item.valuePct);
          const ItemIcon = itemTone.Icon;
          return (
            <div key={item.label} className="flex items-center justify-between gap-3 text-sm">
              <div className="flex items-center gap-2 min-w-0">
                <ItemIcon size={15} className={cn(itemTone.text, "shrink-0")} />
                <div className="min-w-0">
                  <p className="text-[#263044] font-medium truncate">{item.label}</p>
                  {item.detail && (
                    <p className="text-[11px] text-[#667085] truncate">{item.detail}</p>
                  )}
                </div>
              </div>
              <span className={cn("font-bold tabular-nums shrink-0", itemTone.text)}>
                {item.valuePct === null ? "—" : `${item.valuePct}%`}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function StateServicePerformanceChart({
  data,
  emptyLabel = "No scheduled or verified shifts recorded in this period yet.",
}: {
  data: { label: string; scheduled: number; completed: number }[];
  emptyLabel?: string;
}) {
  const hasAny = data.some((d) => d.scheduled > 0 || d.completed > 0);
  if (!hasAny) {
    return (
      <div className="h-52 rounded-xl bg-[#F7F8FA] border border-dashed border-[#E6EAF0] flex items-center justify-center text-center px-6">
        <p className="text-xs text-[#667085]">{emptyLabel}</p>
      </div>
    );
  }

  return (
    <div className="w-full h-56">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
          <defs>
            <linearGradient id="vacsNavyFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#212E61" stopOpacity={0.22} />
              <stop offset="95%" stopColor="#212E61" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#E6EAF0" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: "#667085" }}
            axisLine={{ stroke: "#E6EAF0" }}
            tickLine={false}
          />
          <YAxis
            allowDecimals={false}
            tick={{ fontSize: 11, fill: "#667085" }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#FFFFFF",
              borderColor: "#E6EAF0",
              borderRadius: "12px",
              fontSize: "12px",
              color: "#263044",
            }}
          />
          <Area
            type="monotone"
            dataKey="scheduled"
            name="Scheduled Visits"
            stroke="#CEA663"
            strokeWidth={2.2}
            fill="none"
            dot={{ r: 3, fill: "#CEA663" }}
          />
          <Area
            type="monotone"
            dataKey="completed"
            name="Verified Completed Visits"
            stroke="#212E61"
            strokeWidth={2.5}
            fill="url(#vacsNavyFill)"
            dot={{ r: 3, fill: "#212E61" }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

const BAR_PALETTE = ["#212E61", "#5B9AA8", "#CEA663", "#A3C7CF", "#94A3B8"];

export function DistributionBarList({
  items,
  emptyText = "No records to display yet.",
}: {
  items: { label: string; count: number; pct: number }[];
  emptyText?: string;
}) {
  if (!items || items.length === 0) {
    return <p className="text-xs text-[#667085] py-4">{emptyText}</p>;
  }

  return (
    <div className="space-y-3">
      {items.map((item, idx) => (
        <div key={item.label} className="grid grid-cols-12 items-center gap-3 text-xs">
          <span className="col-span-5 text-[#263044] font-medium truncate" title={item.label}>
            {item.label}
          </span>
          <div className="col-span-5 h-2.5 rounded-full bg-[#EEF2F6] overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${Math.max(item.pct > 0 ? 4 : 0, Math.min(100, item.pct))}%`,
                backgroundColor: BAR_PALETTE[idx % BAR_PALETTE.length],
              }}
            />
          </div>
          <span className="col-span-2 text-right font-bold text-[#212E61] tabular-nums">
            {item.pct}%
          </span>
        </div>
      ))}
    </div>
  );
}

export function KpiStatCard({
  label,
  value,
  subtext,
  icon: Icon,
  tone = "white",
  to,
  onClick,
}: {
  label: string;
  value: string | number;
  subtext?: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  tone?: "navy" | "teal" | "mint" | "gold" | "lavender" | "rose" | "white";
  to?: string;
  onClick?: () => void;
}) {
  const toneStyles: Record<string, string> = {
    navy: "bg-[#212E61] text-white border-[#212E61]",
    teal: "bg-[#EEF6F9] text-[#212E61] border-[#D3E6ED]",
    mint: "bg-[#EEF8F2] text-[#212E61] border-[#D0EBDC]",
    gold: "bg-[#FDF7EB] text-[#212E61] border-[#EFE0BF]",
    lavender: "bg-[#F3F2FC] text-[#212E61] border-[#DFDCF7]",
    rose: "bg-[#FDF1F2] text-[#212E61] border-[#F6D5D9]",
    white: "bg-white text-[#212E61] border-[#E6EAF0]",
  };

  const isDark = tone === "navy";
  const isInteractive = Boolean(to || onClick);

  const cardClasses = cn(
    "group relative w-full text-left rounded-2xl border p-4 flex items-center gap-3.5 transition-all",
    toneStyles[tone] || toneStyles.white,
    isInteractive &&
      (isDark
        ? "cursor-pointer hover:border-[#CEA663] hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CEA663]"
        : "cursor-pointer hover:border-[#212E61]/45 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#212E61]")
  );

  const inner = (
    <>
      <div
        className={cn(
          "w-11 h-11 rounded-xl flex items-center justify-center shrink-0",
          isDark
            ? "bg-white/12 text-[#CEA663]"
            : tone === "gold"
            ? "bg-[#CEA663]/20 text-[#86602B]"
            : tone === "mint"
            ? "bg-[#15803D]/12 text-[#15803D]"
            : tone === "rose"
            ? "bg-[#991B1B]/12 text-[#991B1B]"
            : "bg-[#212E61]/8 text-[#212E61]"
        )}
      >
        <Icon size={21} />
      </div>
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            "text-xl sm:text-2xl font-extrabold tabular-nums leading-tight truncate",
            isDark ? "text-white" : "text-[#212E61]"
          )}
        >
          {value}
        </p>
        <p
          className={cn(
            "text-xs font-semibold truncate mt-0.5",
            isDark ? "text-[#E6EAF0]" : "text-[#475569]"
          )}
        >
          {label}
        </p>
        {subtext && (
          <p
            className={cn(
              "text-[11px] truncate mt-0.5",
              isDark ? "text-[#A3C7CF]" : "text-[#667085]"
            )}
          >
            {subtext}
          </p>
        )}
      </div>
      {isInteractive && (
        <ArrowUpRight
          size={15}
          className={cn(
            "absolute top-3 right-3 opacity-0 group-hover:opacity-80 group-focus-visible:opacity-80 transition-opacity shrink-0",
            isDark ? "text-[#CEA663]" : "text-[#212E61]"
          )}
          aria-hidden="true"
        />
      )}
    </>
  );

  if (to) {
    return (
      <Link to={to} className={cardClasses} aria-label={`${label}: ${value}`}>
        {inner}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={cardClasses} aria-label={`${label}: ${value}`}>
        {inner}
      </button>
    );
  }
  return <div className={cardClasses}>{inner}</div>;
}
