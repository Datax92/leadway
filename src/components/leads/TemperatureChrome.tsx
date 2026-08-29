"use client";

/**
 * Shared Hot / Cold presentation.
 *
 * The list row, the filter chips and the detail pane's buttons all read from
 * one palette here, so a lead cannot be one red in the list and a different red
 * in the pane.
 *
 * Colours are inline rather than Tailwind arbitrary values on purpose: this
 * project has twice shipped a build whose content scanner never saw a
 * `bg-[#…]` string, and the element then renders with no background at all.
 * An inline style cannot be missed by a scanner.
 */

import { Flame, Snowflake } from "lucide-react";
import type { LeadTemperature } from "@/lib/leadTemperature";

export interface TemperatureTone {
  /** Quiet pill, for a list row that must not shout. */
  soft: string;
  softText: string;
  softBorder: string;
  /** The same colour asserted, for an active chip or a pressed button. */
  solid: string;
  onSolid: string;
}

/**
 * Warm against cool. Hot borrows the red already used for the intake badge;
 * Cold is a slate blue that reads as "parked", not as an error.
 */
export const TEMPERATURE_TONES: Record<LeadTemperature, TemperatureTone> = {
  HOT: {
    soft: "#fdece7",
    softText: "#b8492f",
    softBorder: "#f5cec3",
    solid: "#c0563c",
    onSolid: "#ffffff",
  },
  COLD: {
    soft: "#eaf1f6",
    softText: "#4d7590",
    softBorder: "#cfe0eb",
    solid: "#4d7590",
    onSolid: "#ffffff",
  },
};

export function TemperatureIcon({
  temperature,
  size = 12,
}: {
  temperature: LeadTemperature;
  size?: number;
}) {
  const Icon = temperature === "HOT" ? Flame : Snowflake;
  return <Icon size={size} strokeWidth={2} className="shrink-0" aria-hidden />;
}

/**
 * The row and header badge. The word is always present beside the icon —
 * colour and glyph alone would leave the state unreadable to anyone who cannot
 * separate the two hues.
 */
export function TemperaturePill({
  temperature,
  manual,
}: {
  temperature: LeadTemperature;
  manual?: boolean;
}) {
  const tone = TEMPERATURE_TONES[temperature];
  return (
    <span
      title={manual ? "Set by hand" : "Set automatically"}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        padding: "2px 7px",
        borderRadius: 999,
        border: `1px solid ${tone.softBorder}`,
        background: tone.soft,
        color: tone.softText,
        fontSize: 11,
        fontWeight: 600,
        letterSpacing: "0.1px",
        lineHeight: 1.4,
        whiteSpace: "nowrap",
      }}
    >
      <TemperatureIcon temperature={temperature} size={11} />
      {temperature === "HOT" ? "Hot" : "Cold"}
      {/* A dot, not the word "manual" — the tooltip carries the detail and the
          row has no room for a second word. */}
      {manual && <span aria-hidden>·</span>}
    </span>
  );
}
