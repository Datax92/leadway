"use client";

/**
 * Shared chrome for the Employee Directory screens.
 *
 * The list page, the add-employee modal and the performance modal all render
 * the same teal header block and the same stat strip, so those two live here
 * rather than being pasted three times and drifting apart.
 */

import type React from "react";
import { LEAD_STATUS_LABELS, type LeadStatus } from "@/lib/leadStatus";

/** Teal identity bar: icon, small-caps eyebrow, title, and trailing actions. */
export function TealHeader({
  icon,
  eyebrow,
  title,
  subtitle,
  actions,
  titleExtras,
  compact = false,
}: {
  icon: React.ReactNode;
  eyebrow?: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  titleExtras?: React.ReactNode;
  compact?: boolean;
}) {
  return (
    <header
      className={`flex flex-wrap items-center gap-4 bg-[#4f9c99] text-white ${
        compact ? "px-5 py-4 sm:px-6" : "px-5 py-5 sm:px-[26px]"
      }`}
    >
      <div
        className={`flex shrink-0 items-center justify-center rounded-xl border-[1.5px] border-white/45 bg-white/20 ${
          compact ? "h-11 w-11" : "h-[52px] w-[52px]"
        }`}
      >
        {icon}
      </div>

      <div className="min-w-0 flex-1">
        {eyebrow && (
          <p className="text-[11px] tracking-[1.6px] text-white/85 uppercase">{eyebrow}</p>
        )}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          {/*
            Explicit text-white on the heading: @layer base gives every heading
            its own colour, which beats the one inherited from this teal parent.
          */}
          <h2
            className={`truncate font-medium tracking-[0.2px] text-white ${
              compact ? "text-[22px]" : "text-[26px]"
            }`}
          >
            {title}
          </h2>
          {titleExtras}
        </div>
        {subtitle && <div className="mt-1 text-[13.5px] text-white/85">{subtitle}</div>}
      </div>

      {actions && <div className="flex shrink-0 items-center gap-2.5">{actions}</div>}
    </header>
  );
}

/** White pill on the teal bar — "New Employee", "Edit Details". */
export function TealHeaderButton({
  onClick,
  children,
  disabled = false,
}: {
  onClick: () => void;
  children: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-[13.5px] text-[#2f7d78] transition-colors hover:bg-[#eafaf8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-60"
    >
      {children}
    </button>
  );
}

/** Pill that rides beside a name on the teal bar. */
export function HeaderPill({
  children,
  outlined = false,
}: {
  children: React.ReactNode;
  outlined?: boolean;
}) {
  return (
    <span
      className={`shrink-0 rounded-full px-3.5 py-1 text-[11.5px] tracking-[0.9px] whitespace-nowrap ${
        outlined ? "border border-white/55" : "bg-white/22"
      }`}
    >
      {children}
    </span>
  );
}

export interface StatCell {
  label: string;
  value: React.ReactNode;
  /** Tints the whole cell — used for the trailing profit figure. */
  accent?: boolean;
}

/**
 * The divided figure strip under a teal header.
 *
 * Cells are separated by a 1px gap over a line-coloured background rather than
 * borders, so the dividers never double up at the seams.
 */
export function StatStrip({ cells, dense = false }: { cells: StatCell[]; dense?: boolean }) {
  return (
    <div
      className="grid gap-px border-b border-[#dceae8] bg-[#dceae8]"
      style={{
        // `dense` packs six figures into a modal; the default is the four-up
        // page strip. Currency is the widest value, so the dense variant drops
        // a size rather than letting "Rs 1,650,000" ellipsise into nonsense.
        gridTemplateColumns: dense
          ? "repeat(auto-fit, minmax(clamp(120px, 12%, 190px), 1fr))"
          : "repeat(auto-fit, minmax(clamp(140px, 15%, 220px), 1fr))",
      }}
    >
      {cells.map((cell) => (
        <div
          key={cell.label}
          className={`min-w-0 py-4 ${dense ? "px-4 sm:px-5" : "px-5 sm:px-6"} ${cell.accent ? "bg-[#eef8f7]" : "bg-white"}`}
        >
          <p
            className={`text-[11px] tracking-[0.9px] uppercase ${
              cell.accent ? "text-[#2f7d78]" : "text-[#7e918f]"
            }`}
          >
            {cell.label}
          </p>
          <div
            className={`mt-1.5 truncate leading-tight font-semibold tabular-nums ${
              dense ? "text-[21px]" : "text-[26px]"
            } ${cell.accent ? "text-[#2f7d78]" : "text-[#2b3a39]"}`}
          >
            {cell.value}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Won / lost as one figure, coloured either side of the slash. */
export function WonLost({ won, lost, size = "text-[26px]" }: { won: number; lost: number; size?: string }) {
  return (
    <span className={`${size} font-semibold tabular-nums`}>
      <span className="text-[#2f7d78]">{won}</span>
      <span className="mx-0.5 text-[#c3d0ce]">/</span>
      <span className="text-[#c2483a]">{lost}</span>
    </span>
  );
}

/**
 * Lead status pill.
 *
 * Colour groups the lifecycle — waiting, in play, won, lost — and the label is
 * always written out, so the colour is reinforcement rather than the only
 * signal.
 */
const LEAD_PILL_STYLES: Partial<Record<LeadStatus, string>> = {
  NEW: "bg-[#eef5f4] text-[#5b6d6b]",
  UNASSIGNED_NO_CAPACITY: "bg-[#fdeae8] text-[#b4483a]",
  ASSIGNED: "bg-[#fdf3e0] text-[#a97416]",
  ACCEPTED: "bg-[#e4eff7] text-[#3b6f96]",
  CONTACTED: "bg-[#e4eff7] text-[#3b6f96]",
  FOLLOW_UP: "bg-[#e4eff7] text-[#3b6f96]",
  INTERESTED: "bg-[#e4eff7] text-[#3b6f96]",
  NEGOTIATION: "bg-[#fdf3e0] text-[#a97416]",
  NO_RESPONSE: "bg-[#eef5f4] text-[#7e918f]",
  CLOSED_WON: "bg-[#e2f2ee] text-[#2f7d78]",
  CLOSED_LOST: "bg-[#fdeae8] text-[#b4483a]",
  NOT_INTERESTED: "bg-[#eef5f4] text-[#7e918f]",
};

export function LeadStatusPill({ status }: { status: string }) {
  const tone = LEAD_PILL_STYLES[status as LeadStatus] ?? "bg-[#eef5f4] text-[#5b6d6b]";
  return (
    <span className={`inline-block rounded-full px-4 py-1.5 text-[13px] whitespace-nowrap ${tone}`}>
      {LEAD_STATUS_LABELS[status as LeadStatus] ?? status}
    </span>
  );
}

/** Active / Inactive pill for an employee row. */
export function EmployeeStatePill({ status }: { status: "ACTIVE" | "DISABLED" }) {
  const active = status === "ACTIVE";
  return (
    <span
      className={`inline-block rounded-full px-4 py-1.5 text-[13px] whitespace-nowrap ${
        active ? "bg-[#e2f2ee] text-[#2f7d78]" : "bg-[#eef5f4] text-[#7e918f]"
      }`}
    >
      {active ? "Active" : "Inactive"}
    </span>
  );
}
