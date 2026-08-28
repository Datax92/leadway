"use client";

/**
 * The visual vocabulary of the Day End Report, built to the approved design.
 *
 * Every figure on that page is an attainment — something measured against a
 * target — so the primitives take `actual` and `target` rather than a
 * pre-computed percentage. Working the ratio out in one place is what keeps a
 * donut, a bar and a portfolio row telling the same story about one number.
 */

import type { ReactNode } from "react";

/** Sampled from the reference so nothing here is an approximation. */
export const TEAL = {
  deep: "#2f7d78",
  attendance: "#3d8b85",
  attendanceDark: "#2c6f6a",
  mtd: "#4f9c99",
  ytd: "#72b3ae",
  ring: "#3f8f8a",
  amber: "#dda63f",
  red: "#c9483c",
  track: "#e4efed",
  border: "#e6f0ee",
  card: "#ffffff",
  soft: "#f4f9f8",
  page: "#eaf2f0",
  ink: "#123734",
  body: "#4a5f5d",
  muted: "#7e918f",
  faint: "#9aacaa",
} as const;

/**
 * Colour carries the verdict, derived from one rule rather than chosen per
 * call site: on or over target, close to it, or behind.
 */
export function toneFor(ratio: number): string {
  if (ratio >= 1) return TEAL.ring;
  if (ratio >= 0.7) return TEAL.amber;
  return TEAL.red;
}

/** The teal rounded-square icon badge that heads every card in the design. */
export function CardIcon({ children }: { children: ReactNode }) {
  return (
    <span className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[11px] bg-[#3f8f8a] text-white">
      {children}
    </span>
  );
}

export function SectionCard({
  icon,
  title,
  actions,
  children,
  className = "",
  bodyClassName = "",
}: {
  icon?: ReactNode;
  title: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section
      className={`flex flex-col rounded-[18px] border border-[#e6f0ee] bg-white ${className}`}
    >
      <header className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 pb-1 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          {icon && <CardIcon>{icon}</CardIcon>}
          <h2 className="truncate text-[19px] font-semibold tracking-[-0.2px] text-[#123734]">
            {title}
          </h2>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
      </header>
      <div className={`min-h-0 flex-1 px-5 pt-4 pb-5 sm:px-6 ${bodyClassName}`}>{children}</div>
    </section>
  );
}

/**
 * An attainment ring.
 *
 * The arc is clamped to one full circle, but the printed number is not: 310% is
 * shown as 310% over a complete ring. A ring that wrapped twice would be
 * indistinguishable from 100%, and one that rescaled to fit would make every
 * other donut on the page mean something different.
 */
export function Donut({
  actual,
  target,
  label,
  size = 152,
  thickness = 15,
  color,
  trackColor = TEAL.track,
  decimals = 0,
  labelClassName = "text-[16px] text-[#123734]",
  valueClassName,
}: {
  actual: number;
  target: number;
  label?: string;
  size?: number;
  thickness?: number;
  color?: string;
  trackColor?: string;
  decimals?: number;
  labelClassName?: string;
  valueClassName?: string;
}) {
  const ratio = target > 0 ? actual / target : 0;
  const shown = Math.min(Math.max(ratio, 0), 1);
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  const stroke = color ?? toneFor(ratio);
  const percent = ratio * 100;
  const text = `${percent.toFixed(decimals)}%`;

  return (
    <figure className="flex flex-col items-center gap-3">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          role="img"
          aria-label={`${label ?? "Attainment"}: ${text} of target — ${actual.toLocaleString()} of ${target.toLocaleString()}`}
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={trackColor}
            strokeWidth={thickness}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={stroke}
            strokeWidth={thickness}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - shown)}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
            style={{ transition: "stroke-dashoffset 600ms ease-out" }}
          />
        </svg>
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span
            className={
              valueClassName ??
              "text-[27px] leading-none font-semibold tabular-nums text-[#123734]"
            }
            title={`${actual.toLocaleString()} of ${target.toLocaleString()}`}
          >
            {text}
          </span>
        </div>
      </div>
      {label && <figcaption className={labelClassName}>{label}</figcaption>}
    </figure>
  );
}

export interface Series {
  key: string;
  label: string;
  color: string;
  /** One value per month, January first. */
  values: number[];
}

/**
 * The grouped monthly chart: one cluster per month, one bar per series.
 *
 * The y-axis is built from "nice" round steps rather than the raw peak, so the
 * gridline labels read 0 / 500 / 1000 like the design instead of 0 / 313 / 626.
 */
export function GroupedBarChart({
  series,
  monthLabels,
  height = 300,
}: {
  series: Series[];
  monthLabels: string[];
  height?: number;
}) {
  const peak = Math.max(1, ...series.flatMap((s) => s.values));
  const top = niceCeiling(peak);
  // The topmost gridline label is centred on its line, so without this inset
  // its upper half would be clipped by the plot's own edge.
  const plot = height - 32;
  const usable = plot - 14;
  const gridlines = [0, 0.5, 1];

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[620px]">
        <div className="flex" style={{ height: plot }}>
          {/* Y axis */}
          <div className="relative w-11 shrink-0">
            {gridlines.map((fraction) => (
              <span
                key={fraction}
                className="absolute right-2 -translate-y-1/2 text-[12px] tabular-nums text-[#9aacaa]"
                style={{ bottom: fraction * usable }}
              >
                {formatAxis(top * fraction)}
              </span>
            ))}
          </div>

          <div className="relative flex-1">
            {gridlines.map((fraction) => (
              <span
                key={fraction}
                aria-hidden
                className="absolute right-0 left-0 border-t border-dashed border-[#e0ebe9]"
                style={{ bottom: fraction * usable }}
              />
            ))}

            <div className="absolute inset-0 flex items-end gap-[3px]">
              {monthLabels.map((month, index) => (
                <div
                  key={month}
                  className="flex h-full min-w-0 flex-1 items-end justify-center gap-[2px]"
                >
                  {series.map((s) => {
                    const value = s.values[index] ?? 0;
                    return (
                      <div
                        key={s.key}
                        title={`${month} · ${s.label}: ${value.toLocaleString()}`}
                        className="w-full max-w-[11px] rounded-t-[3px]"
                        style={{
                          height: Math.max(Math.round((value / top) * usable), value > 0 ? 2 : 0),
                          backgroundColor: s.color,
                          transition: "height 600ms ease-out",
                        }}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex">
          <span className="w-11 shrink-0" />
          <div className="flex flex-1 gap-[3px] pt-2">
            {monthLabels.map((month) => (
              <span
                key={month}
                className="min-w-0 flex-1 text-center text-[12.5px] text-[#7e918f]"
              >
                {month}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** A rounded axis maximum, so gridlines read 500 / 1000 rather than 313 / 626. */
function niceCeiling(value: number): number {
  if (value <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  for (const step of [1, 2, 2.5, 5, 10]) {
    const candidate = step * magnitude;
    if (candidate >= value) return candidate;
  }
  return 10 * magnitude;
}

function formatAxis(value: number): string {
  if (value >= 1_000_000) return `${Math.round(value / 100_000) / 10}M`;
  if (value >= 1_000) return `${Math.round(value / 100) / 10}k`.replace(".0k", "k");
  return String(Math.round(value));
}

export function ChartLegend({ series }: { series: Series[] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
      {series.map((s) => (
        <span key={s.key} className="flex items-center gap-2 text-[14px] text-[#4a5f5d]">
          <span
            aria-hidden
            className="h-[4px] w-[18px] rounded-full"
            style={{ backgroundColor: s.color }}
          />
          {s.label}
        </span>
      ))}
    </div>
  );
}

/** A portfolio row: letter badge, name, share bar, amount. */
export function PortfolioRow({
  label,
  value,
  total,
  tint,
  formatValue,
}: {
  label: string;
  value: number;
  total: number;
  tint: string;
  formatValue: (value: number) => string;
}) {
  const share = total > 0 ? value / total : 0;

  return (
    <div className="flex items-center gap-4 border-b border-[#f0f6f5] py-3.5 last:border-b-0">
      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[14px] font-semibold text-white"
        style={{ backgroundColor: tint }}
        aria-hidden
      >
        {label.charAt(0)}
      </span>

      <span className="w-[104px] shrink-0 truncate text-[15px] text-[#123734]">{label}</span>

      <span className="h-[5px] min-w-[60px] flex-1 overflow-hidden rounded-full bg-[#e4efed]">
        <span
          className="block h-full rounded-full"
          style={{
            width: `${Math.max(share * 100, value > 0 ? 2 : 0)}%`,
            backgroundColor: TEAL.ring,
            transition: "width 600ms ease-out",
          }}
        />
      </span>

      <span className="shrink-0 text-right text-[15px] font-semibold tabular-nums text-[#2f7d78]">
        {formatValue(value)}
      </span>
    </div>
  );
}

export function EmptyNote({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-[12px] border border-dashed border-[#cfe2e0] bg-[#f4f9f8] px-5 py-8 text-center text-[13px] text-[#9aacaa]">
      {children}
    </div>
  );
}
