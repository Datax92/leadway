"use client";

/**
 * The Day End Report's visual vocabulary, built to the approved design.
 *
 * **Every design value here is an inline style, not a Tailwind class.** That is
 * deliberate. Tailwind only emits an arbitrary value like `bg-[#3d8b85]` if its
 * scanner saw that exact string in a file it was watching; a stale cache, a
 * partial file copy, or a build that ran before these files existed silently
 * drops the rule and the card renders transparent. This screen has to be exact
 * on any machine, so its colours and sizes do not depend on a build step
 * noticing them.
 *
 * Every figure is an attainment — something measured against a target — so the
 * primitives take `actual` and `target` rather than a pre-computed percentage.
 * Working the ratio out in one place is what keeps a donut, a bar and a
 * portfolio row telling the same story about one number.
 */

import type { CSSProperties, ReactNode } from "react";

/** Sampled from the reference. */
export const T = {
  page: "#eaf2f0",
  ink: "#123734",
  body: "#4a5f5d",
  muted: "#7e918f",
  faint: "#9aacaa",

  attendance: "#3d8b85",
  attendanceDark: "#2c6f6a",
  mtd: "#4f9c99",
  ytd: "#72b3ae",

  ring: "#3f8f8a",
  ringDeep: "#2f7d78",
  amber: "#dda63f",
  red: "#c9483c",

  track: "#e4efed",
  border: "#e6f0ee",
  divider: "#f0f6f5",
  softCard: "#f8fbfb",
  white: "#ffffff",
} as const;

/** On or over target, close to it, or behind — one rule, not a per-call choice. */
export function toneFor(ratio: number): string {
  if (ratio >= 1) return T.ring;
  if (ratio >= 0.7) return T.amber;
  return T.red;
}

const card: CSSProperties = {
  background: T.white,
  border: `1px solid ${T.border}`,
  borderRadius: 18,
  display: "flex",
  flexDirection: "column",
};

/** The teal rounded-square icon badge heading every card in the design. */
export function CardIcon({ children }: { children: ReactNode }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: 38,
        height: 38,
        flexShrink: 0,
        borderRadius: 11,
        background: T.ring,
        color: T.white,
      }}
    >
      {children}
    </span>
  );
}

export function SectionCard({
  icon,
  title,
  actions,
  children,
  style,
}: {
  icon?: ReactNode;
  title: string;
  actions?: ReactNode;
  children: ReactNode;
  style?: CSSProperties;
}) {
  return (
    <section style={{ ...card, ...style }}>
      <header
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          padding: "20px 22px 4px",
        }}
      >
        <span style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
          {icon && <CardIcon>{icon}</CardIcon>}
          <h2
            style={{
              margin: 0,
              fontSize: 19,
              fontWeight: 600,
              letterSpacing: "-0.2px",
              color: T.ink,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {title}
          </h2>
        </span>
        {actions && (
          <span style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 14 }}>
            {actions}
          </span>
        )}
      </header>
      <div style={{ flex: 1, minHeight: 0, padding: "14px 22px 22px" }}>{children}</div>
    </section>
  );
}

/**
 * An attainment ring.
 *
 * The arc is clamped to one full circle, but the printed number is not: 310%
 * reads 310% over a complete ring. A ring that wrapped twice would be
 * indistinguishable from 100%, and one that rescaled to fit would make every
 * other donut on the page mean something different.
 */
export function Donut({
  actual,
  target,
  label,
  size = 116,
  thickness = 13,
  color,
  trackColor = T.track,
  decimals = 0,
  valueSize = 22,
  valueColor,
}: {
  actual: number;
  target: number;
  label?: string;
  size?: number;
  thickness?: number;
  color?: string;
  trackColor?: string;
  decimals?: number;
  valueSize?: number;
  valueColor?: string;
}) {
  const ratio = target > 0 ? actual / target : 0;
  const shown = Math.min(Math.max(ratio, 0), 1);
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  const stroke = color ?? toneFor(ratio);
  const text = `${(ratio * 100).toFixed(decimals)}%`;

  return (
    <figure
      style={{
        margin: 0,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 12,
      }}
    >
      <div style={{ position: "relative", width: size, height: size, flexShrink: 0 }}>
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
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            pointerEvents: "none",
          }}
        >
          <span
            title={`${actual.toLocaleString()} of ${target.toLocaleString()}`}
            style={{
              fontSize: valueSize,
              lineHeight: 1,
              fontWeight: 700,
              fontVariantNumeric: "tabular-nums",
              color: valueColor ?? T.ink,
            }}
          >
            {text}
          </span>
        </div>
      </div>
      {label && (
        <figcaption style={{ fontSize: 15, color: T.ink, textAlign: "center" }}>{label}</figcaption>
      )}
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
 * The y-axis rounds to a "nice" ceiling so gridlines read 0 / 500 / 1000 like
 * the design rather than 0 / 313 / 626, and reserves headroom so the topmost
 * label is not clipped by the plot's own edge.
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
  const plot = height - 30;
  const usable = plot - 16;
  const gridlines = [0, 0.5, 1];

  return (
    <div style={{ overflowX: "auto" }}>
      <div style={{ minWidth: 600 }}>
        <div style={{ display: "flex", height: plot }}>
          <div style={{ position: "relative", width: 46, flexShrink: 0 }}>
            {gridlines.map((fraction) => (
              <span
                key={fraction}
                style={{
                  position: "absolute",
                  right: 10,
                  bottom: fraction * usable,
                  transform: "translateY(50%)",
                  fontSize: 13,
                  fontVariantNumeric: "tabular-nums",
                  color: T.faint,
                }}
              >
                {formatAxis(top * fraction)}
              </span>
            ))}
          </div>

          <div style={{ position: "relative", flex: 1 }}>
            {gridlines.map((fraction) => (
              <span
                key={fraction}
                aria-hidden
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  bottom: fraction * usable,
                  borderTop: `1px dashed ${T.track}`,
                }}
              />
            ))}

            <div
              style={{
                position: "absolute",
                inset: 0,
                display: "flex",
                alignItems: "flex-end",
                gap: 4,
              }}
            >
              {monthLabels.map((month, index) => (
                <div
                  key={month}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    height: "100%",
                    display: "flex",
                    alignItems: "flex-end",
                    justifyContent: "center",
                    gap: 3,
                  }}
                >
                  {series.map((s) => {
                    const value = s.values[index] ?? 0;
                    return (
                      <div
                        key={s.key}
                        title={`${month} · ${s.label}: ${value.toLocaleString()}`}
                        style={{
                          width: "100%",
                          maxWidth: 9,
                          height: Math.max(
                            Math.round((value / top) * usable),
                            value > 0 ? 3 : 0
                          ),
                          borderRadius: "3px 3px 0 0",
                          background: s.color,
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

        <div style={{ display: "flex" }}>
          <span style={{ width: 46, flexShrink: 0 }} />
          <div style={{ display: "flex", flex: 1, gap: 4, paddingTop: 8 }}>
            {monthLabels.map((month) => (
              <span
                key={month}
                style={{
                  flex: 1,
                  minWidth: 0,
                  textAlign: "center",
                  fontSize: 13,
                  color: T.muted,
                }}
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
  if (value >= 10_000) return `${Math.round(value / 1_000)}k`;
  return String(Math.round(value));
}

export function ChartLegend({ series }: { series: Series[] }) {
  return (
    <span style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px 20px" }}>
      {series.map((s) => (
        <span
          key={s.key}
          style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, color: T.body }}
        >
          <span
            aria-hidden
            style={{ width: 18, height: 4, borderRadius: 999, background: s.color }}
          />
          {s.label}
        </span>
      ))}
    </span>
  );
}

/** A portfolio row: letter badge, name, share bar, amount. */
export function PortfolioRow({
  label,
  value,
  total,
  tint,
  formatValue,
  last = false,
}: {
  label: string;
  value: number;
  total: number;
  tint: string;
  formatValue: (value: number) => string;
  last?: boolean;
}) {
  const share = total > 0 ? value / total : 0;

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 16,
        padding: "14px 0",
        borderBottom: last ? "none" : `1px solid ${T.divider}`,
      }}
    >
      <span
        aria-hidden
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: 36,
          height: 36,
          flexShrink: 0,
          borderRadius: 999,
          background: tint,
          color: T.white,
          fontSize: 14,
          fontWeight: 600,
        }}
      >
        {label.charAt(0)}
      </span>

      <span
        style={{
          width: 104,
          flexShrink: 0,
          fontSize: 15,
          color: T.ink,
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        {label}
      </span>

      <span
        style={{
          flex: 1,
          minWidth: 40,
          height: 5,
          borderRadius: 999,
          background: T.track,
          overflow: "hidden",
        }}
      >
        <span
          style={{
            display: "block",
            height: "100%",
            width: `${Math.max(share * 100, value > 0 ? 2 : 0)}%`,
            borderRadius: 999,
            background: T.ring,
            transition: "width 600ms ease-out",
          }}
        />
      </span>

      <span
        style={{
          flexShrink: 0,
          textAlign: "right",
          fontSize: 15,
          fontWeight: 600,
          fontVariantNumeric: "tabular-nums",
          color: T.ringDeep,
        }}
      >
        {formatValue(value)}
      </span>
    </div>
  );
}

export function EmptyNote({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        borderRadius: 12,
        border: `1px dashed #cfe2e0`,
        background: T.softCard,
        padding: "32px 20px",
        textAlign: "center",
        fontSize: 13,
        color: T.faint,
      }}
    >
      {children}
    </div>
  );
}
