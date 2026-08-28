"use client";

/**
 * The Day End Report — the dashboard both roles land on.
 *
 * Same page, two scopes: an admin sees the whole team summed, an employee sees
 * only their own numbers. Nothing here is role-forked beyond that scope and the
 * "leads waiting to be accepted" block, which only an employee can act on.
 *
 * Everything measured is an attainment against a target (see `lib/kpi`), so the
 * page is built from four sections that all read the same figures:
 *
 *   Attendance      layout only — no backend yet, by instruction
 *   KPI (MTD)       this month against this month's target
 *   KPI (YTD)       the year so far, month by month
 *   Portfolio (YTD) closed revenue split by deal category
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { useProtectedRoute } from "@/hooks/useProtectedRoute";
import { FullPageSpinner } from "@/components/admin/AdminShared";
import { useLeads, type Lead } from "@/hooks/useLeads";
import { useFinancials, useMyDeals } from "@/hooks/useFinancials";
import { useEmployeeKpi, useTeamKpi } from "@/hooks/useKpi";
import { useMyProfile } from "@/hooks/useEmployees";
import { resolveRange } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { DEAL_CATEGORIES } from "@/lib/constants/deals";
import { KPI_METRIC_LABELS } from "@/lib/kpi";
import { LeadDetailModal } from "@/components/LeadDetailModal";
import {
  AttendanceStrip,
} from "@/components/dashboard/AttendanceStrip";
import {
  BarChart,
  Donut,
  EmptyNote,
  Figure,
  ProgressRow,
  SectionCard,
  TEAL,
  type BarPoint,
} from "@/components/dashboard/dayEndChrome";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  ListChecks,
  Target,
  Users,
} from "lucide-react";

const ALL_TIME_RANGE = resolveRange("ALL");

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

export default function HomePage() {
  const { user, role, loading, getIdToken } = useAuth();
  const { isAuthorized } = useProtectedRoute(["admin", "employee"]);
  const isAdmin = role === "admin";

  const { leads } = useLeads((role as "admin" | "employee") ?? null, user?.uid);
  const { totals } = useFinancials(ALL_TIME_RANGE, isAdmin);
  const { totals: myDealsTotals } = useMyDeals(user?.uid, ALL_TIME_RANGE);

  const profile = useMyProfile(user?.uid);
  const teamKpi = useTeamKpi(isAdmin);
  const ownKpi = useEmployeeKpi(isAdmin ? undefined : user?.uid, profile.targets);
  const kpi = isAdmin ? teamKpi : ownKpi;

  const [viewingLead, setViewingLead] = useState<Lead | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    if (!loading && user) {
      const timer = setTimeout(() => setMounted(true), 40);
      return () => clearTimeout(timer);
    }
  }, [loading, user]);

  if (loading || !user || !isAuthorized) {
    return <FullPageSpinner />;
  }

  const awaitingAccept = leads.filter((lead) => lead.status === "ASSIGNED");
  const activePipeline = leads.filter(
    (lead) =>
      lead.status !== "CLOSED_WON" &&
      lead.status !== "CLOSED_LOST" &&
      lead.status !== "NOT_INTERESTED"
  );

  // The person's real name if we have it; otherwise the local part of their
  // email, title-cased, which is still better than "there".
  const displayName =
    profile.name ??
    (user.email
      ? user.email.split("@")[0].replace(/[._-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
      : isAdmin
        ? "Admin"
        : "there");

  const revenueYtd = kpi.ytd.revenue;
  const portfolioTotal = DEAL_CATEGORIES.reduce(
    (total, category) => total + (kpi.portfolio[category] ?? 0),
    0
  );

  // The bar chart plots connects, the metric with enough monthly volume to read
  // as a shape. Its target line is the monthly target, flat across the year.
  const connectPoints: BarPoint[] = kpi.byMonth.map((month) => ({
    label: month.label,
    value: month.counts.connects,
    target: kpi.mtdTargets.connects,
  }));

  const quickLinks = isAdmin
    ? [
        { name: "Leads", href: "/admin/leads?filter=active", icon: Target, badge: `${activePipeline.length} active` },
        { name: "Team", href: "/admin/employees/directory", icon: Users, badge: `${teamKpi.headcount} people` },
        { name: "Closed Deals", href: "/admin/financials/deals", icon: CheckCircle2, badge: `${totals.dealCount} won` },
        { name: "Reports", href: "/admin/financials/reports", icon: ListChecks, badge: "P&L" },
      ]
    : [
        { name: "My Leads", href: "/employee/leads?filter=active", icon: Target, badge: `${activePipeline.length} active` },
        { name: "Pending", href: "/employee/leads?filter=pending", icon: Clock, badge: `${awaitingAccept.length} waiting` },
        { name: "My Stats", href: "/employee/performance/stats", icon: ListChecks, badge: `${myDealsTotals.count} won` },
      ];

  return (
    <div
      className={`space-y-5 transition-all duration-500 ease-out ${
        mounted ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
      }`}
    >
      {/* ---------------------------------------------------------------- */}
      {/* Greeting                                                          */}
      {/* ---------------------------------------------------------------- */}
      <header className="overflow-hidden rounded-2xl border border-[#e0eeec] bg-gradient-to-r from-[#3f8f8a] to-[#2f7d78] px-6 py-6 sm:px-7 sm:py-7">
        <p className="text-[13px] text-white/75">
          {new Intl.DateTimeFormat("en-GB", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric",
          }).format(new Date())}
        </p>
        <h1 className="mt-1 text-[26px] leading-tight font-medium text-white sm:text-[30px]">
          Hi {displayName}
        </h1>
        <p className="mt-1 text-[15px] text-white/85">
          Day End Report
          <span className="ml-2 rounded-full bg-white/15 px-2.5 py-0.5 text-[11.5px] text-white/90">
            {isAdmin ? "Whole team" : "Your performance"}
          </span>
        </p>
      </header>

      {/* Leads still waiting on this employee — the one thing on this page   */}
      {/* that is an action rather than a report.                             */}
      {!isAdmin && awaitingAccept.length > 0 && (
        <section className="rounded-2xl border border-[#e3d8bf] bg-[#fbf6ea] px-5 py-4">
          <div className="mb-3 flex items-center gap-2">
            <AlertTriangle className="shrink-0 text-[#c99a3f]" size={17} />
            <h2 className="text-[14px] font-medium text-[#6f5a29]">
              {awaitingAccept.length} lead{awaitingAccept.length === 1 ? "" : "s"} waiting for you to accept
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
                  <span className="text-[13.5px] text-[#2b3a39]">{lead.name}</span>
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
      {/* Headline figures                                                  */}
      {/* ---------------------------------------------------------------- */}
      <div className="grid grid-cols-2 divide-[#f0f6f5] overflow-hidden rounded-2xl border border-[#e0eeec] bg-white shadow-[0_1px_2px_rgba(24,60,58,0.04)] sm:grid-cols-3 lg:grid-cols-5 lg:divide-x">
        <Figure
          label="Connects MTD"
          value={kpi.mtd.connects.toLocaleString()}
          hint={`of ${kpi.mtdTargets.connects.toLocaleString()} target`}
        />
        <Figure
          label="Registrations MTD"
          value={kpi.mtd.registrations.toLocaleString()}
          hint={`of ${kpi.mtdTargets.registrations.toLocaleString()} target`}
        />
        <Figure
          label="Meetings MTD"
          value={kpi.mtd.meetings.toLocaleString()}
          hint={`of ${kpi.mtdTargets.meetings.toLocaleString()} target`}
        />
        <Figure
          label="Revenue YTD"
          value={formatMoney(revenueYtd)}
          hint={`${kpi.ytd.registrations.toLocaleString()} deals closed`}
          tone={TEAL.deep}
        />
        <Figure
          label="Active Pipeline"
          value={activePipeline.length.toLocaleString()}
          hint={`${awaitingAccept.length} awaiting acceptance`}
        />
      </div>

      {/* ---------------------------------------------------------------- */}
      {/* Attendance — layout only                                          */}
      {/* ---------------------------------------------------------------- */}
      <AttendanceStrip />

      {/* ---------------------------------------------------------------- */}
      {/* KPI — month to date                                               */}
      {/* ---------------------------------------------------------------- */}
      <SectionCard
        title="KPI — Month to Date"
        subtitle="From the 1st of this month until now, against this month's target."
      >
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
          {kpi.mtdReadings.map((reading) => (
            <Donut
              key={reading.metric}
              actual={reading.actual}
              target={reading.target}
              label={reading.label}
              caption={
                reading.metric === "connects"
                  ? "Calls of 1:10 or longer"
                  : reading.metric === "registrations"
                    ? "Deals closed"
                    : "Meetings held"
              }
            />
          ))}
        </div>
      </SectionCard>

      {/* ---------------------------------------------------------------- */}
      {/* KPI — year to date                                                */}
      {/* ---------------------------------------------------------------- */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.6fr_1fr]">
        <SectionCard
          title="KPI — Year to Date"
          subtitle={`Connects per month. The dashed line is the monthly target of ${kpi.mtdTargets.connects.toLocaleString()}.`}
        >
          <BarChart points={connectPoints} height={286} />
        </SectionCard>

        <SectionCard
          title="Target Achieved (YTD)"
          subtitle="The year so far, against the target scaled to the months elapsed."
        >
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-3 lg:grid-cols-1">
            {kpi.ytdReadings.map((reading) => (
              <div key={reading.metric} className="flex items-center gap-4">
                <Donut
                  actual={reading.actual}
                  target={reading.target}
                  label=""
                  size={78}
                  thickness={9}
                />
                <div className="min-w-0">
                  <div className="text-[13px] text-[#2b3a39]">{KPI_METRIC_LABELS[reading.metric]}</div>
                  <div className="mt-0.5 text-[11.5px] tabular-nums text-[#9aacaa]">
                    {reading.actual.toLocaleString()} of {reading.target.toLocaleString()}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      </div>

      {/* ---------------------------------------------------------------- */}
      {/* Portfolio                                                         */}
      {/* ---------------------------------------------------------------- */}
      <SectionCard
        title="Current Portfolio (YTD)"
        subtitle="Closed revenue this year, split by the category recorded on each deal."
        actions={
          <span className="rounded-full bg-[#e8f5f3] px-3 py-1 text-[12px] tabular-nums text-[#2f7d78]">
            {formatMoney(portfolioTotal)}
          </span>
        }
      >
        {portfolioTotal === 0 ? (
          <EmptyNote>
            No closed deals recorded this year yet. The split appears once deals are entered with a
            portfolio category.
          </EmptyNote>
        ) : (
          <div className="space-y-4">
            {DEAL_CATEGORIES.map((category) => (
              <ProgressRow
                key={category}
                label={category}
                value={kpi.portfolio[category] ?? 0}
                total={portfolioTotal}
                formatValue={formatMoney}
              />
            ))}
          </div>
        )}
      </SectionCard>

      {/* ---------------------------------------------------------------- */}
      {/* Quick links                                                       */}
      {/* ---------------------------------------------------------------- */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {quickLinks.map((link) => (
          <Link
            key={link.name}
            href={link.href}
            className="group flex items-center justify-between gap-3 rounded-xl border border-[#e0eeec] bg-white px-4 py-3.5 transition-colors hover:border-[#8cc3bf]"
          >
            <span className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#e8f5f3] text-[#2f7d78]">
                <link.icon size={16} />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[13.5px] text-[#2b3a39]">{link.name}</span>
                <span className="block truncate text-[11.5px] text-[#9aacaa]">{link.badge}</span>
              </span>
            </span>
            <ArrowRight
              size={15}
              className="shrink-0 text-[#c3d7d5] transition-transform group-hover:translate-x-0.5 group-hover:text-[#3f8f8a]"
            />
          </Link>
        ))}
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
