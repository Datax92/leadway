"use client";

/**
 * The attendance card from the Day End Report.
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
import { Building2, Wifi, HelpCircle } from "lucide-react";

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
    <div className="min-w-0">
      <div className="mb-2 text-center text-[14.5px] font-medium text-white/90">{label}</div>
      <div
        className={`flex h-[52px] min-w-[104px] items-center justify-center rounded-[12px] px-4 text-[16px] font-semibold tabular-nums sm:min-w-[122px] ${
          emphasis ? "bg-[#2c6f6a] text-white" : "bg-white text-[#123734]"
        }`}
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
    <section className="flex flex-wrap items-center justify-between gap-x-8 gap-y-6 rounded-[18px] bg-[#3d8b85] px-6 py-6 sm:px-8">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-[30px] leading-none font-bold tracking-[-0.4px] text-white">
            Attendance
          </h2>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/18 px-2.5 py-1 text-[12px] font-medium text-white">
            <NetworkIcon size={12} />
            {NETWORK_LABELS[network]}
          </span>
        </div>
        <p className="mt-2 text-[15px] text-white/80">{formatBusinessDate(new Date())}</p>
      </div>

      <div className="flex flex-wrap items-end gap-x-5 gap-y-4">
        <TimeBox label="Check In" value={formatClock(today?.firstAt ?? null)} />
        <TimeBox label="Check Out" value={formatClock(today?.lastAt ?? null)} />
        <TimeBox
          label="Total Working hr"
          // A day that has opened but has barely run reads "0min". The dash is
          // reserved for a day with no record at all — the two are different
          // things and an em dash for both would hide someone just starting.
          value={today?.firstAt ? (today.minutes > 0 ? formatWorkedHours(today.minutes) : "0min") : "—"}
          emphasis
        />
      </div>
    </section>
  );
}
