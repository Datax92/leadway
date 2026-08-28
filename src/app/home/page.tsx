"use client";

/**
 * The Day End Report — the dashboard both roles land on, built to the approved
 * design.
 *
 * Same page, two scopes: an admin sees the whole team summed, an employee sees
 * only their own numbers. Nothing is role-forked beyond that scope and the
 * "leads waiting to be accepted" block, which only an employee can act on.
 *
 * Everything measured is an attainment against a target (see `lib/kpi`):
 *
 *   Attendance       observed from activity, located by IP (`lib/attendance`)
 *   MTD / YTD        weighted attainment across the three KPIs
 *   KPI – MTD        each KPI this month against this month's target
 *   KPI – YTD        the year month by month, all three series
 *   Target Achieved  revenue against the revenue target
 *   Portfolio (YTD)  closed revenue split by deal category
 */

import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { useProtectedRoute } from "@/hooks/useProtectedRoute";
import { FullPageSpinner } from "@/components/admin/AdminShared";
import { useLeads, type Lead } from "@/hooks/useLeads";
import { useEmployeeKpi, useTeamKpi } from "@/hooks/useKpi";
import { useMyProfile } from "@/hooks/useEmployees";
import { useAttendance } from "@/hooks/useAttendance";
import { formatMoney, formatCompactMoney } from "@/lib/money";
import { DEAL_CATEGORIES } from "@/lib/constants/deals";
import { MONTH_SHORT_LABELS } from "@/lib/kpi";
import { LeadDetailModal } from "@/components/LeadDetailModal";
import { AttendanceStrip } from "@/components/dashboard/AttendanceStrip";
import {
  ChartLegend,
  Donut,
  EmptyNote,
  GroupedBarChart,
  PortfolioRow,
  SectionCard,
  TEAL,
  type Series,
} from "@/components/dashboard/dayEndChrome";
import { AlertTriangle, Briefcase, Clock, Target, TrendingUp } from "lucide-react";

/** Portfolio badge tints, darkest first, matching the design's ordering. */
const CATEGORY_TINTS: Record<string, string> = {
  Rental: "#3f8f8a",
  Installment: "#5aa8a3",
  Investment: "#8cc3bf",
};

function CountdownBadge({ deadline }: { deadline: { toMillis?: () => number } | null | undefined }) {
  const deadlineMs = deadline?.toMillis?.() ?? null;
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!deadlineMs) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [deadlineMs]);

  if (!deadlineMs) return null;

  const remaining = deadlineMs - now;
  if (remaining <= 0) {
    return (
      <span className="flex shrink-0 items-center gap-1 rounded-full border border-[#efc9c0] bg-[#fdeeeb] px-2.5 py-0.5 text-[11.5px] text-[#a33a29]">
        <Clock size={11} />
        Window closed
      </span>
    );
  }

  const minutes = Math.floor(remaining / 60000);
  const seconds = Math.floor((remaining % 60000) / 1000);

  return (
    <span className="flex shrink-0 items-center gap-1 rounded-full border border-[#e3d8bf] bg-[#fbf6ea] px-2.5 py-0.5 text-[11.5px] tabular-nums text-[#8a7440]">
      <Clock size={11} />
      {minutes}:{String(seconds).padStart(2, "0")} left
    </span>
  );
}

/** The two flat teal tiles beside Attendance. */
function PeriodTile({
  label,
  attainment,
  background,
}: {
  label: string;
  attainment: number;
  background: string;
}) {
  return (
    <div
      className="flex min-w-[168px] flex-1 flex-col items-center gap-3 rounded-[18px] px-5 py-5"
      style={{ backgroundColor: background }}
    >
      <span className="self-start text-[16px] font-semibold text-white">{label}</span>
      <Donut
        actual={attainment}
        target={1}
        size={104}
        thickness={11}
        color="#ffffff"
        trackColor="rgba(255,255,255,0.28)"
        decimals={1}
        valueClassName="text-[19px] leading-none font-semibold tabular-nums text-white"
      />
    </div>
  );
}

export default function HomePage() {
  const { user, role, loading, getIdToken } = useAuth();
  const { isAuthorized } = useProtectedRoute(["admin", "employee"]);
  const isAdmin = role === "admin";

  const { leads } = useLeads((role as "admin" | "employee") ?? null, user?.uid);
  const profile = useMyProfile(user?.uid);
  const teamKpi = useTeamKpi(isAdmin);
  const ownKpi = useEmployeeKpi(isAdmin ? undefined : user?.uid, profile.targets);
  const kpi = isAdmin ? teamKpi : ownKpi;
  const attendance = useAttendance(user?.uid, getIdToken);

  const [viewingLead, setViewingLead] = useState<Lead | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    if (!loading && user) {
      const timer = setTimeout(() => setMounted(true), 40);
      return () => clearTimeout(timer);
    }
  }, [loading, user]);

  const series = useMemo<Series[]>(
    () => [
      {
        key: "connects",
        label: "Connects",
        color: "#3f8f8a",
        values: kpi.byMonth.map((m) => m.counts.connects),
      },
      {
        key: "registrations",
        label: "Client Registration",
        color: "#123734",
        values: kpi.byMonth.map((m) => m.counts.registrations),
      },
      {
        key: "meetings",
        label: "Meeting",
        color: "#8cc3bf",
        values: kpi.byMonth.map((m) => m.counts.meetings),
      },
    ],
    [kpi.byMonth]
  );

  if (loading || !user || !isAuthorized) {
    return <FullPageSpinner />;
  }

  const awaitingAccept = leads.filter((lead) => lead.status === "ASSIGNED");

  // The person's real name if we have it; otherwise the local part of their
  // email, title-cased, which is still better than "there".
  const displayName =
    profile.name ??
    (user.email
      ? user.email.split("@")[0].replace(/[._-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
      : isAdmin
        ? "Admin"
        : "there");

  const portfolioTotal = DEAL_CATEGORIES.reduce(
    (total, category) => total + (kpi.portfolio[category] ?? 0),
    0
  );

  return (
    <div
      className={`space-y-4 transition-all duration-500 ease-out ${
        mounted ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
      }`}
    >
      {/* ---------------------------------------------------------------- */}
      {/* Greeting                                                          */}
      {/* ---------------------------------------------------------------- */}
      <header>
        <h1 className="text-[34px] leading-tight font-bold tracking-[-0.6px] text-[#123734] sm:text-[40px]">
          Hi {displayName}
        </h1>
        <p className="mt-0.5 text-[24px] leading-tight font-semibold text-[#4f9c99] sm:text-[28px]">
          Day End Report
        </p>
      </header>

      {/* Leads still waiting on this employee — the one thing on this page   */}
      {/* that is an action rather than a report.                             */}
      {!isAdmin && awaitingAccept.length > 0 && (
        <section className="rounded-[18px] border border-[#e3d8bf] bg-[#fbf6ea] px-5 py-4">
          <div className="mb-3 flex items-center gap-2">
            <AlertTriangle className="shrink-0 text-[#c99a3f]" size={17} />
            <h2 className="text-[14px] font-semibold text-[#6f5a29]">
              {awaitingAccept.length} lead{awaitingAccept.length === 1 ? "" : "s"} waiting for you to
              accept
            </h2>
          </div>
          <div className="space-y-2">
            {awaitingAccept.map((lead) => (
              <button
                key={lead.id}
                type="button"
                onClick={() => setViewingLead(lead)}
                className="flex w-full flex-col justify-between gap-3 rounded-xl border border-[#efe6d0] bg-white px-4 py-3 text-left transition-colors hover:border-[#8cc3bf] sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <span className="text-[13.5px] text-[#123734]">{lead.name}</span>
                  <p className="mt-0.5 truncate text-[11.5px] text-[#9aacaa]">
                    {lead.source.replace(/_/g, " ").toLowerCase()}
                    {lead.campaignName ? ` · ${lead.campaignName}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  {lead.acceptDeadlineAt && <CountdownBadge deadline={lead.acceptDeadlineAt} />}
                  <span className="rounded-full bg-[#3f8f8a] px-3.5 py-1.5 text-[12.5px] text-white">
                    Review &amp; Accept
                  </span>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* ---------------------------------------------------------------- */}
      {/* Attendance + the two period tiles                                 */}
      {/* ---------------------------------------------------------------- */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_auto]">
        <AttendanceStrip today={attendance.today} />
        <div className="flex gap-4">
          <PeriodTile label="MTD" attainment={kpi.mtdOverall} background={TEAL.mtd} />
          <PeriodTile label="YTD" attainment={kpi.ytdOverall} background={TEAL.ytd} />
        </div>
      </div>

      {/* ---------------------------------------------------------------- */}
      {/* KPI — MTD and YTD                                                 */}
      {/* ---------------------------------------------------------------- */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)]">
        <SectionCard icon={<TrendingUp size={19} />} title="KPI – MTD">
          <div className="flex h-full flex-wrap items-center justify-around gap-6 pt-2">
            {kpi.mtdReadings.map((reading) => (
              <Donut
                key={reading.metric}
                actual={reading.actual}
                target={reading.target}
                label={reading.label}
              />
            ))}
          </div>
        </SectionCard>

        <SectionCard
          icon={<TrendingUp size={19} />}
          title="KPI – YTD"
          actions={
            <>
              <ChartLegend series={series} />
              <span className="rounded-full bg-[#f0f6f5] px-3.5 py-1.5 text-[13.5px] tabular-nums text-[#4a5f5d]">
                {kpi.year}
              </span>
            </>
          }
        >
          <GroupedBarChart series={series} monthLabels={[...MONTH_SHORT_LABELS]} />
        </SectionCard>
      </div>

      {/* ---------------------------------------------------------------- */}
      {/* Target Achieved + Portfolio                                       */}
      {/* ---------------------------------------------------------------- */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)]">
        <SectionCard icon={<Target size={19} />} title="Target Achieved">
          <div className="grid grid-cols-2 gap-4 pt-1">
            {(
              [
                { label: "MTD", actual: kpi.mtd.revenue, target: kpi.mtdTargets.revenue },
                { label: "YTD", actual: kpi.ytd.revenue, target: kpi.ytdTargets.revenue },
              ] as const
            ).map((cell) => (
              <div
                key={cell.label}
                className="rounded-[14px] border border-[#eaf3f2] bg-[#f8fbfb] px-4 py-5"
              >
                <div className="mb-3 text-[15px] font-medium text-[#4a5f5d]">{cell.label}</div>
                <Donut actual={cell.actual} target={cell.target} size={132} thickness={13} decimals={2} />
                <p className="mt-3 text-center text-[12px] tabular-nums text-[#9aacaa]">
                  {formatMoney(cell.actual)} of {formatMoney(cell.target)}
                </p>
              </div>
            ))}
          </div>
        </SectionCard>

        <SectionCard icon={<Briefcase size={19} />} title="Current Portfolio (YTD)">
          {portfolioTotal === 0 ? (
            <EmptyNote>
              No closed deals recorded this year yet. The split appears once deals are entered with a
              portfolio category.
            </EmptyNote>
          ) : (
            <>
              <div>
                {DEAL_CATEGORIES.map((category) => (
                  <PortfolioRow
                    key={category}
                    label={category}
                    value={kpi.portfolio[category] ?? 0}
                    total={portfolioTotal}
                    tint={CATEGORY_TINTS[category] ?? TEAL.ring}
                    // Compact here: the exact figure would crowd out the bar
                    // it labels, and it is on the Closed Deals ledger anyway.
                    formatValue={formatCompactMoney}
                  />
                ))}
              </div>
              <div className="mt-5 flex items-center justify-between border-t border-[#e6f0ee] pt-4">
                <span className="text-[12px] tracking-[1.1px] text-[#9aacaa] uppercase">
                  Total Portfolio
                </span>
                <span
                  className="text-[21px] font-bold tabular-nums text-[#2f7d78]"
                  title={formatMoney(portfolioTotal)}
                >
                  {formatCompactMoney(portfolioTotal)}
                </span>
              </div>
            </>
          )}
        </SectionCard>
      </div>

      {viewingLead && (
        <LeadDetailModal
          lead={leads.find((lead) => lead.id === viewingLead.id) ?? viewingLead}
          onClose={() => setViewingLead(null)}
          getIdToken={getIdToken}
          userRole={role as "employee" | "admin"}
        />
      )}
    </div>
  );
}
