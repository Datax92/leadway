"use client";

/**
 * Attendance — presentation only, by explicit instruction.
 *
 * There is no attendance backend yet and this component deliberately does not
 * invent one: nothing here reads Firestore, nothing writes, and no figure is
 * derived from lead or KPI data. The month grid is generated from the calendar
 * alone and every day renders as "not recorded".
 *
 * When the backend arrives, the only change needed is to pass a real
 * `days` array in place of the generated one — the shape is already the shape
 * a day record would have.
 */

import { CalendarCheck, Info } from "lucide-react";
import { BUSINESS_TIMEZONE } from "@/lib/dates";
import { TEAL } from "./dayEndChrome";

export type AttendanceMark = "PRESENT" | "ABSENT" | "LATE" | "LEAVE" | "OFF" | "UNRECORDED";

export interface AttendanceDay {
  /** Day of the month, 1-based. */
  day: number;
  mark: AttendanceMark;
}

const MARK_STYLES: Record<AttendanceMark, { dot: string; label: string }> = {
  PRESENT: { dot: "bg-[#3f8f8a]", label: "Present" },
  LATE: { dot: "bg-[#d0a04a]", label: "Late" },
  ABSENT: { dot: "bg-[#c9705c]", label: "Absent" },
  LEAVE: { dot: "bg-[#8cc3bf]", label: "Leave" },
  OFF: { dot: "bg-[#dceae8]", label: "Weekly off" },
  UNRECORDED: { dot: "bg-[#eef4f3]", label: "Not recorded" },
};

/** Days in the current month, in the business timezone. */
function daysInCurrentMonth(): number {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: BUSINESS_TIMEZONE,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());

  const year = Number(parts.find((p) => p.type === "year")?.value);
  const month = Number(parts.find((p) => p.type === "month")?.value);
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function AttendanceStrip({ days }: { days?: AttendanceDay[] }) {
  const grid: AttendanceDay[] =
    days ??
    Array.from({ length: daysInCurrentMonth() }, (_, index) => ({
      day: index + 1,
      mark: "UNRECORDED" as const,
    }));

  const tally = grid.reduce<Record<AttendanceMark, number>>(
    (counts, entry) => ({ ...counts, [entry.mark]: counts[entry.mark] + 1 }),
    { PRESENT: 0, ABSENT: 0, LATE: 0, LEAVE: 0, OFF: 0, UNRECORDED: 0 }
  );

  const recorded = grid.length - tally.UNRECORDED;

  return (
    <section className="rounded-2xl border border-[#e0eeec] bg-white shadow-[0_1px_2px_rgba(24,60,58,0.04)]">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#f0f6f5] px-5 py-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#e8f5f3] text-[#2f7d78]">
            <CalendarCheck size={16} />
          </span>
          <div>
            <h2 className="text-[15px] font-medium text-[#2b3a39]">Attendance</h2>
            <p className="text-[12px] text-[#9aacaa]">This month, {BUSINESS_TIMEZONE.split("/")[1]} time</p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e3d8bf] bg-[#fbf6ea] px-3 py-1 text-[11.5px] text-[#8a7440]">
          <Info size={12} />
          Layout only — not yet recording
        </span>
      </header>

      <div className="px-5 py-5">
        <div className="flex flex-wrap gap-1.5">
          {grid.map((entry) => (
            <div
              key={entry.day}
              title={`${entry.day} — ${MARK_STYLES[entry.mark].label}`}
              className={`flex h-8 w-8 items-center justify-center rounded-md border text-[11px] tabular-nums ${
                entry.mark === "UNRECORDED"
                  ? "border-[#eaf3f2] bg-[#f7fbfa] text-[#b8c7c5]"
                  : `border-transparent text-white ${MARK_STYLES[entry.mark].dot}`
              }`}
            >
              {entry.day}
            </div>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[#f0f6f5] pt-4">
          {(["PRESENT", "LATE", "ABSENT", "LEAVE"] as const).map((mark) => (
            <span key={mark} className="flex items-center gap-2 text-[12px] text-[#5b6d6b]">
              <span className={`h-2.5 w-2.5 rounded-full ${MARK_STYLES[mark].dot}`} />
              {MARK_STYLES[mark].label}
              <span className="tabular-nums text-[#9aacaa]">{tally[mark]}</span>
            </span>
          ))}
          <span className="ml-auto text-[12px] text-[#9aacaa]" style={{ color: TEAL.faint }}>
            {recorded} of {grid.length} days recorded
          </span>
        </div>
      </div>
    </section>
  );
}
