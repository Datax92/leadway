"use client";

/**
 * The attendance bar from the Day End Report.
 *
 * Check In, Check Out and Total Working hr are **observed, not declared**: the
 * day opens on the employee's first signed-in activity and closes on their
 * last, so there is no control to press and nothing to falsify except by
 * actually working. The office/remote badge is decided server-side from the
 * request's own IP — see `lib/attendance`.
 *
 * Styled inline for the same reason as the rest of `dayEndChrome`: this card's
 * teal ground must never depend on a build step having noticed the file.
 */

import { formatBusinessDate } from "@/lib/dates";
import {
  formatClock,
  formatWorkedHours,
  NETWORK_LABELS,
  type AttendanceNetwork,
} from "@/lib/attendance";
import type { AttendanceDay } from "@/hooks/useAttendance";
import { Building2, Wifi, HelpCircle } from "lucide-react";
import { T } from "./dayEndChrome";

const NETWORK_ICON: Record<AttendanceNetwork, typeof Building2> = {
  OFFICE: Building2,
  REMOTE: Wifi,
  UNKNOWN: HelpCircle,
};

/** A white value pill; the total is inverted to the darker teal, as designed. */
function TimeBox({
  label,
  value,
  emphasis = false,
}: {
  label: string;
  value: string;
  emphasis?: boolean;
}) {
  return (
    <div style={{ minWidth: 0 }}>
      <div
        style={{
          marginBottom: 8,
          textAlign: "center",
          fontSize: 14.5,
          fontWeight: 500,
          color: "rgba(255,255,255,0.92)",
        }}
      >
        {label}
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          height: 46,
          minWidth: 112,
          padding: "0 18px",
          borderRadius: 12,
          fontSize: 16,
          fontWeight: 600,
          fontVariantNumeric: "tabular-nums",
          background: emphasis ? T.attendanceDark : T.white,
          color: emphasis ? T.white : T.ink,
        }}
      >
        {value}
      </div>
    </div>
  );
}

export function AttendanceStrip({ today }: { today: AttendanceDay | null }) {
  const network = today?.network ?? "UNKNOWN";
  const NetworkIcon = NETWORK_ICON[network];

  return (
    <section
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "24px 32px",
        borderRadius: 18,
        background: T.attendance,
        padding: "26px 30px",
      }}
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
          <h2
            style={{
              margin: 0,
              fontSize: 30,
              lineHeight: 1,
              fontWeight: 700,
              letterSpacing: "-0.4px",
              color: T.white,
            }}
          >
            Attendance
          </h2>
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              borderRadius: 999,
              background: "rgba(255,255,255,0.18)",
              padding: "4px 10px",
              fontSize: 12,
              fontWeight: 500,
              color: T.white,
            }}
          >
            <NetworkIcon size={12} />
            {NETWORK_LABELS[network]}
          </span>
        </div>
        <p style={{ margin: "8px 0 0", fontSize: 15, color: "rgba(255,255,255,0.8)" }}>
          {formatBusinessDate(new Date())}
        </p>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", gap: "16px 20px" }}>
        <TimeBox label="Check In" value={formatClock(today?.firstAt ?? null)} />
        <TimeBox label="Check Out" value={formatClock(today?.lastAt ?? null)} />
        <TimeBox
          label="Total Working hr"
          // A day that has opened but has barely run reads "0min". The dash is
          // reserved for a day with no record at all — the two are different
          // things and one glyph for both would hide someone just starting.
          value={today?.firstAt ? (today.minutes > 0 ? formatWorkedHours(today.minutes) : "0min") : "—"}
          emphasis
        />
      </div>
    </section>
  );
}
