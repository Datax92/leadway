"use client";

/**
 * The Day End Report — the dashboard both roles land on, built to the approved
 * design.
 *
 * Same page, two scopes: an admin sees the whole team summed, an employee sees
 * only their own numbers. Nothing is role-forked beyond that scope and the
 * "leads waiting to be accepted" block, which only an employee can act on.
 *
 * Layout and every design value are inline styles rather than Tailwind
 * arbitrary classes — see the note at the top of `dayEndChrome`. This screen
 * must render identically on any machine, including one whose Tailwind build
 * never scanned these files.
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
  T,
  type Series,
} from "@/components/dashboard/dayEndChrome";
import { useElementWidth } from "@/components/dashboard/useElementWidth";
import { AlertTriangle, Briefcase, Clock, Target, TrendingUp } from "lucide-react";

/**
 * Above this container width the design lays out side by side. Measured on
 * the container in JS rather than declared in a media query — see
 * `useElementWidth` for why.
 */
const WIDE = 900;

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
  const expired = remaining <= 0;
  const minutes = Math.floor(Math.max(remaining, 0) / 60000);
  const seconds = Math.floor((Math.max(remaining, 0) % 60000) / 1000);

  return (
    <span
      style={{
        display: "flex",
        flexShrink: 0,
        alignItems: "center",
        gap: 5,
        borderRadius: 999,
        border: `1px solid ${expired ? "#efc9c0" : "#e3d8bf"}`,
        background: expired ? "#fdeeeb" : "#fbf6ea",
        padding: "2px 10px",
        fontSize: 11.5,
        fontVariantNumeric: "tabular-nums",
        color: expired ? "#a33a29" : "#8a7440",
      }}
    >
      <Clock size={11} />
      {expired ? "Window closed" : `${minutes}:${String(seconds).padStart(2, "0")} left`}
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
      style={{
        display: "flex",
        flex: 1,
        minWidth: 172,
        flexDirection: "column",
        alignItems: "center",
        gap: 12,
        borderRadius: 18,
        background,
        padding: "20px 22px",
      }}
    >
      <span style={{ alignSelf: "flex-start", fontSize: 16, fontWeight: 600, color: T.white }}>
        {label}
      </span>
      <Donut
        actual={attainment}
        target={1}
        size={110}
        thickness={12}
        color={T.white}
        trackColor="rgba(255,255,255,0.28)"
        decimals={1}
        valueSize={21}
        valueColor={T.white}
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
  const { ref: frameRef, width: frameWidth } = useElementWidth<HTMLDivElement>();
  const wide = frameWidth >= WIDE;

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

  // A denied read is not the same as a quiet month. Saying so beats a wall of
  // honest-looking zeros that are really a permissions problem.
  const dataError = kpi.error ?? attendance.error;

  const rowStyle = (columns: string) => ({
    display: "grid",
    gridTemplateColumns: wide ? columns : "minmax(0, 1fr)",
    gap: 16,
  });

  return (
    <div
      ref={frameRef}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 16,
        opacity: mounted ? 1 : 0,
        transform: mounted ? "translateY(0)" : "translateY(12px)",
        transition: "opacity 500ms ease-out, transform 500ms ease-out",
      }}
    >
      {/* ------------------------------------------------------------------ */}
      {/* Greeting                                                            */}
      {/* ------------------------------------------------------------------ */}
      <header>
        <h1
          style={{
            margin: 0,
            fontSize: 40,
            lineHeight: 1.15,
            fontWeight: 700,
            letterSpacing: "-0.8px",
            color: T.ink,
          }}
        >
          Hi {displayName}
        </h1>
        <p
          style={{
            margin: "2px 0 0",
            fontSize: 28,
            lineHeight: 1.2,
            fontWeight: 600,
            color: T.mtd,
          }}
        >
          Day End Report
        </p>
      </header>

      {dataError && (
        <div
          role="alert"
          style={{
            display: "flex",
            alignItems: "flex-start",
            gap: 10,
            borderRadius: 14,
            border: "1px solid #f0c4bd",
            background: "#fdeeeb",
            padding: "12px 16px",
            fontSize: 13,
            color: "#a33a29",
          }}
        >
          <AlertTriangle size={15} style={{ marginTop: 1, flexShrink: 0 }} />
          <span>
            {dataError} Figures below may read zero until this is resolved — if these collections
            are new, the Firestore Security Rules need deploying (<code>npm run deploy:rules</code>).
          </span>
        </div>
      )}

      {/* Leads still waiting on this employee — the one thing on this page   */}
      {/* that is an action rather than a report.                             */}
      {!isAdmin && awaitingAccept.length > 0 && (
        <section
          style={{
            borderRadius: 18,
            border: "1px solid #e3d8bf",
            background: "#fbf6ea",
            padding: "16px 20px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
            <AlertTriangle size={17} style={{ flexShrink: 0, color: "#c99a3f" }} />
            <h2 style={{ margin: 0, fontSize: 14, fontWeight: 600, color: "#6f5a29" }}>
              {awaitingAccept.length} lead{awaitingAccept.length === 1 ? "" : "s"} waiting for you to
              accept
            </h2>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {awaitingAccept.map((lead) => (
              <button
                key={lead.id}
                type="button"
                onClick={() => setViewingLead(lead)}
                style={{
                  display: "flex",
                  width: "100%",
                  flexWrap: "wrap",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                  borderRadius: 12,
                  border: "1px solid #efe6d0",
                  background: T.white,
                  padding: "12px 16px",
                  textAlign: "left",
                  cursor: "pointer",
                }}
              >
                <span style={{ minWidth: 0 }}>
                  <span style={{ fontSize: 13.5, color: T.ink }}>{lead.name}</span>
                  <span
                    style={{
                      display: "block",
                      marginTop: 2,
                      fontSize: 11.5,
                      color: T.faint,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {lead.source.replace(/_/g, " ").toLowerCase()}
                    {lead.campaignName ? ` · ${lead.campaignName}` : ""}
                  </span>
                </span>
                <span style={{ display: "flex", flexShrink: 0, alignItems: "center", gap: 12 }}>
                  {lead.acceptDeadlineAt && <CountdownBadge deadline={lead.acceptDeadlineAt} />}
                  <span
                    style={{
                      borderRadius: 999,
                      background: T.ring,
                      padding: "6px 14px",
                      fontSize: 12.5,
                      color: T.white,
                    }}
                  >
                    Review &amp; Accept
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* Attendance + the two period tiles                                   */}
      {/* ------------------------------------------------------------------ */}
      <div style={rowStyle("minmax(0, 1.6fr) minmax(0, 1fr)")}>
        <AttendanceStrip today={attendance.today} />
        <div style={{ display: "flex", gap: 16 }}>
          <PeriodTile label="MTD" attainment={kpi.mtdOverall} background={T.mtd} />
          <PeriodTile label="YTD" attainment={kpi.ytdOverall} background={T.ytd} />
        </div>
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* KPI — MTD and YTD                                                   */}
      {/* ------------------------------------------------------------------ */}
      <div style={rowStyle("minmax(0, 0.72fr) minmax(0, 1fr)")}>
        <SectionCard icon={<TrendingUp size={19} />} title="KPI – MTD">
          <div
            style={{
              display: "flex",
              height: "100%",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-around",
              gap: 20,
              paddingTop: 6,
            }}
          >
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
              <span
                style={{
                  borderRadius: 999,
                  background: T.divider,
                  padding: "6px 14px",
                  fontSize: 13.5,
                  fontVariantNumeric: "tabular-nums",
                  color: T.body,
                }}
              >
                {kpi.year}
              </span>
            </>
          }
        >
          <GroupedBarChart series={series} monthLabels={[...MONTH_SHORT_LABELS]} />
        </SectionCard>
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* Target Achieved + Portfolio                                         */}
      {/* ------------------------------------------------------------------ */}
      <div style={rowStyle("minmax(0, 0.72fr) minmax(0, 1fr)")}>
        <SectionCard icon={<Target size={19} />} title="Target Achieved">
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, paddingTop: 4 }}>
            {(
              [
                { label: "MTD", actual: kpi.mtd.revenue, target: kpi.mtdTargets.revenue },
                { label: "YTD", actual: kpi.ytd.revenue, target: kpi.ytdTargets.revenue },
              ] as const
            ).map((cell) => (
              <div
                key={cell.label}
                style={{
                  borderRadius: 14,
                  border: `1px solid #eaf3f2`,
                  background: T.softCard,
                  padding: "18px 14px",
                }}
              >
                <div style={{ marginBottom: 12, fontSize: 15, fontWeight: 500, color: T.body }}>
                  {cell.label}
                </div>
                <Donut actual={cell.actual} target={cell.target} size={116} thickness={12} decimals={2} valueSize={20} />
                <p
                  style={{
                    margin: "12px 0 0",
                    textAlign: "center",
                    fontSize: 11.5,
                    fontVariantNumeric: "tabular-nums",
                    color: T.faint,
                  }}
                >
                  {formatCompactMoney(cell.actual)} of {formatCompactMoney(cell.target)}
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
                {DEAL_CATEGORIES.map((category, index) => (
                  <PortfolioRow
                    key={category}
                    label={category}
                    value={kpi.portfolio[category] ?? 0}
                    total={portfolioTotal}
                    tint={CATEGORY_TINTS[category] ?? T.ring}
                    // Compact here: the exact figure would crowd out the bar it
                    // labels, and it is on the Closed Deals ledger anyway.
                    formatValue={formatCompactMoney}
                    last={index === DEAL_CATEGORIES.length - 1}
                  />
                ))}
              </div>
              <div
                style={{
                  marginTop: 18,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  borderTop: `1px solid ${T.border}`,
                  paddingTop: 16,
                }}
              >
                <span
                  style={{
                    fontSize: 12,
                    letterSpacing: "1.1px",
                    textTransform: "uppercase",
                    color: T.faint,
                  }}
                >
                  Total Portfolio
                </span>
                <span
                  title={formatMoney(portfolioTotal)}
                  style={{
                    fontSize: 22,
                    fontWeight: 700,
                    fontVariantNumeric: "tabular-nums",
                    color: T.ringDeep,
                  }}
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
