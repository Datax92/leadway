"use client";

/**
 * The attendance bar, built to `Day End Dashboard.dc.html`.
 *
 * Check In, Check Out and Total Working hr are **observed, not declared**: the
 * day opens on the employee's first signed-in activity and closes on their
 * last, so there is no control to press and nothing to falsify except by
 * actually working. The office/remote badge is decided server-side from the
 * request's own IP — see `lib/attendance`.
 */

import { formatBusinessDate } from "@/lib/dates";
import {
  formatClock,
  formatWorkedHours,
  NETWORK_LABELS,
  type AttendanceNetwork,
} from "@/lib/attendance";
import type { AttendanceDay } from "@/hooks/useAttendance";
import { D } from "./dayEndChrome";

const NETWORK_GLYPH: Record<AttendanceNetwork, string> = {
  // Building, wifi and question-mark, drawn in the design's own 24px stroke style.
  OFFICE: "M4 21V6l8-3 8 3v15M9 21v-5h6v5M8 10h.01M12 10h.01M16 10h.01",
  REMOTE: "M2 8.5a16 16 0 0 1 20 0M5 12a11 11 0 0 1 14 0M8.5 15.5a6 6 0 0 1 7 0M12 19h.01",
  UNKNOWN: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 17h.01M9.6 9.2a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .9-1 1.6",
};

/** A value pill. The total is inverted to the darkest teal, as the design does. */
function TimeBox({ label, value, filled }: { label: string; value: string; filled: boolean }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, minWidth: 0 }}>
      <span
        style={{
          fontSize: 12.5,
          fontWeight: 600,
          letterSpacing: "0.1px",
          opacity: 0.92,
          whiteSpace: "nowrap",
        }}
      >
        {label}
      </span>
      <span
        style={{
          padding: "9px 16px",
          borderRadius: 8,
          fontSize: 13.5,
          fontWeight: 600,
          fontVariantNumeric: "tabular-nums",
          whiteSpace: "nowrap",
          background: filled ? D.tealDark : "#fff",
          color: filled ? "#fff" : D.ink,
        }}
      >
        {value}
      </span>
    </div>
  );
}

export function AttendanceStrip({ today }: { today: AttendanceDay | null }) {
  const network = today?.network ?? "UNKNOWN";

  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "18px 24px",
        minWidth: 0,
        overflow: "hidden",
        padding: "22px 26px",
        borderRadius: D.cardRadius,
        background: D.attendanceBg,
        color: "#fff",
        boxShadow: D.cardShadow,
      }}
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span style={{ fontSize: 26, fontWeight: 800, letterSpacing: "-0.7px" }}>Attendance</span>
          <span
            title={`Recorded from ${NETWORK_LABELS[network].toLowerCase()} network`}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              padding: "3px 9px",
              borderRadius: 16,
              background: "rgba(255,255,255,0.18)",
              fontSize: 11,
              fontWeight: 600,
              letterSpacing: "0.2px",
              whiteSpace: "nowrap",
            }}
          >
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d={NETWORK_GLYPH[network]} />
            </svg>
            {NETWORK_LABELS[network]}
          </span>
        </div>
        <div
          style={{
            fontSize: 13,
            fontWeight: 500,
            opacity: 0.85,
            marginTop: 2,
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {formatBusinessDate(new Date())}
        </div>
      </div>

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "flex-end",
          gap: "14px 20px",
          minWidth: 0,
        }}
      >
        <TimeBox label="Check In" value={formatClock(today?.firstAt ?? null)} filled={false} />
        <TimeBox label="Check Out" value={formatClock(today?.lastAt ?? null)} filled={false} />
        <TimeBox
          label="Total Working hr"
          // A day that has opened but barely run reads "0min". The dash is
          // reserved for a day with no record at all — one glyph for both would
          // hide someone who has just started.
          value={today?.firstAt ? (today.minutes > 0 ? formatWorkedHours(today.minutes) : "0min") : "—"}
          filled
        />
      </div>
    </div>
  );
}
