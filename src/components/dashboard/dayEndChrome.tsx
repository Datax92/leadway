"use client";

/**
 * The visual vocabulary of the Day End Report.
 *
 * Every figure on that page is an attainment — something measured against a
 * target — so the primitives here all take `actual` and `target` rather than a
 * pre-computed percentage. Working out the ratio in one place is what keeps a
 * donut, a bar and a progress row telling the same story about the same number.
 */

import type { ReactNode } from "react";

export const TEAL = {
  deep: "#2f7d78",
  mid: "#3f8f8a",
  light: "#4f9c99",
  pale: "#8cc3bf",
  track: "#e4f0ee",
  border: "#e0eeec",
  surface: "#f7fbfa",
  ink: "#2b3a39",
  body: "#5b6d6b",
  muted: "#7e918f",
  faint: "#9aacaa",
  over: "#2f7d78",
  under: "#d0a04a",
  behind: "#c9705c",
} as const;

/**
 * Colour carries the verdict, so it is derived from one rule rather than being
 * chosen per call site: on or over target, nearly there, or behind.
 */
export function toneFor(ratio: number): string {
  if (ratio >= 1) return TEAL.over;
  if (ratio >= 0.7) return TEAL.under;
  return TEAL.behind;
}

export function SectionCard({
  title,
  subtitle,
  actions,
  children,
  className = "",
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-2xl border border-[#e0eeec] bg-white shadow-[0_1px_2px_rgba(24,60,58,0.04)] ${className}`}
    >
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[#f0f6f5] px-5 py-4">
        <div className="min-w-0">
          <h2 className="text-[15px] font-medium tracking-[0.2px] text-[#2b3a39]">{title}</h2>
          {subtitle && <p className="mt-0.5 text-[12px] text-[#9aacaa]">{subtitle}</p>}
        </div>
        {actions}
      </header>
      <div className="px-5 py-5">{children}</div>
    </section>
  );
}

/**
 * An attainment ring.
 *
 * The arc is clamped to a full circle, but the printed number is not: 310% is
 * shown as 310% over a complete ring. A ring that wrapped round a second time
 * would be indistinguishable from 100%, and one that scaled to fit would make
 * every other donut on the page unreadable.
 */
export function Donut({
  actual,
  target,
  label,
  caption,
  size = 132,
  thickness = 12,
}: {
  actual: number;
  target: number;
  label: string;
  caption?: string;
  size?: number;
  thickness?: number;
}) {
  const ratio = target > 0 ? actual / target : 0;
  const shown = Math.min(Math.max(ratio, 0), 1);
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  const color = toneFor(ratio);
  const percent = Math.round(ratio * 100);
  // Below this the ring is too small to hold two lines of text without the
  // fraction spilling over the stroke, so only the percentage is drawn.
  const compact = size < 100;

  return (
    <figure className="flex flex-col items-center gap-2.5">
      <div className="relative" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          role="img"
          aria-label={`${label}: ${percent}% of target — ${actual.toLocaleString()} of ${target.toLocaleString()}`}
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={TEAL.track}
            strokeWidth={thickness}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={thickness}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - shown)}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
            className="donut-arc"
          />
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span
            className={`${compact ? "text-[15px]" : "text-[22px]"} leading-none font-medium tabular-nums`}
            style={{ color }}
          >
            {percent}%
          </span>
          {!compact && (
            <span className="mt-1 text-[11px] tabular-nums text-[#9aacaa]">
              {actual.toLocaleString()}/{target.toLocaleString()}
            </span>
          )}
        </div>
      </div>
      {(label || caption) && (
        <figcaption className="text-center">
          {label && <div className="text-[13px] text-[#2b3a39]">{label}</div>}
          {caption && <div className="mt-0.5 text-[11.5px] text-[#9aacaa]">{caption}</div>}
        </figcaption>
      )}
    </figure>
  );
}

export interface BarPoint {
  label: string;
  value: number;
  /** Drawn as a dashed rule across the bar, so "behind" is visible at a glance. */
  target?: number;
}

/**
 * Monthly performance, one bar per month elapsed.
 *
 * Bars are scaled against the tallest of the values *and* the target, so a
 * month that badly missed still shows the target line above it instead of the
 * line falling off the top of the chart.
 */
export function BarChart({
  points,
  height = 168,
  format = (n: number) => n.toLocaleString(),
}: {
  points: BarPoint[];
  height?: number;
  format?: (value: number) => string;
}) {
  if (points.length === 0) {
    return <EmptyNote>No months recorded yet this year.</EmptyNote>;
  }

  // Headroom, so a target line at exactly the peak lands inside the plot with
  // room for its own label rather than flush against the top edge.
  const peak =
    Math.max(1, ...points.map((point) => Math.max(point.value, point.target ?? 0))) * 1.15;

  // Every point carries the same target in practice, so the rule is drawn once
  // across the whole plot rather than segmented per bar — a broken line reads
  // as several different thresholds.
  const target = points.find((point) => point.target && point.target > 0)?.target ?? null;
  const plot = height - 26;
  const targetOffset = target ? Math.round((target / peak) * plot) : null;

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[420px]">
        <div className="relative flex items-end gap-2" style={{ height: plot }}>
          {targetOffset !== null && (
            <>
              <span
                aria-hidden
                className="pointer-events-none absolute right-0 left-0 border-t border-dashed border-[#c9705c]/60"
                style={{ bottom: targetOffset }}
              />
              <span
                className="pointer-events-none absolute right-0 rounded-sm bg-white px-1 text-[10.5px] tabular-nums text-[#c9705c]"
                style={{ bottom: targetOffset + 3 }}
              >
                target {format(target!)}
              </span>
            </>
          )}

          {points.map((point) => {
            const barHeight = Math.round((point.value / peak) * plot);
            const met = point.target ? point.value >= point.target : true;

            return (
              <div
                key={point.label}
                className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
                title={`${point.label}: ${format(point.value)}`}
              >
                <span className="text-[10.5px] tabular-nums text-[#9aacaa]">
                  {point.value > 0 ? format(point.value) : ""}
                </span>
                <div
                  className="w-full max-w-[34px] rounded-t-[5px] transition-[height] duration-500"
                  style={{
                    height: Math.max(barHeight, point.value > 0 ? 3 : 1),
                    backgroundColor: met ? TEAL.mid : TEAL.pale,
                  }}
                />
              </div>
            );
          })}
        </div>

        <div className="mt-1.5 flex gap-2">
          {points.map((point) => (
            <span
              key={point.label}
              className="min-w-0 flex-1 text-center text-[11px] text-[#7e918f]"
            >
              {point.label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

/** A labelled share-of-total row — the portfolio breakdown. */
export function ProgressRow({
  label,
  value,
  total,
  formatValue,
}: {
  label: string;
  value: number;
  total: number;
  formatValue: (value: number) => string;
}) {
  const share = total > 0 ? value / total : 0;

  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[13px] text-[#2b3a39]">{label}</span>
        <span className="text-[13px] tabular-nums text-[#5b6d6b]">
          {formatValue(value)}
          <span className="ml-2 text-[11.5px] text-[#9aacaa]">{Math.round(share * 100)}%</span>
        </span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#e4f0ee]">
        <div
          className="h-full rounded-full bg-[#3f8f8a] transition-[width] duration-500"
          style={{ width: `${Math.max(share * 100, value > 0 ? 2 : 0)}%` }}
        />
      </div>
    </div>
  );
}

/** A single headline figure in the summary strip. */
export function Figure({
  label,
  value,
  hint,
  tone = TEAL.ink,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: string;
}) {
  return (
    <div className="min-w-0 px-4 py-3.5">
      <div className="text-[11px] tracking-[0.9px] text-[#7e918f] uppercase">{label}</div>
      <div
        className="mt-1 truncate text-[21px] leading-tight font-medium tabular-nums"
        style={{ color: tone }}
        title={value}
      >
        {value}
      </div>
      {hint && <div className="mt-0.5 truncate text-[11.5px] text-[#9aacaa]">{hint}</div>}
    </div>
  );
}

export function EmptyNote({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-[#cfe2e0] bg-[#f7fbfa] px-5 py-8 text-center text-[12.5px] text-[#9aacaa]">
      {children}
    </div>
  );
}
