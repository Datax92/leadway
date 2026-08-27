"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { useProtectedRoute } from "@/hooks/useProtectedRoute";
import { FullPageSpinner } from "@/components/admin/AdminShared";
import { useLeads } from "@/hooks/useLeads";
import { useFinancials, useMyDeals } from "@/hooks/useFinancials";
import { resolveRange } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { LeadDetailModal } from "@/components/LeadDetailModal";
import {
  AlertTriangle, Clock, Users, Briefcase,
  TrendingUp, Target, DollarSign, Activity, ChevronRight,
  ListChecks, PlusCircle, CheckCircle2, IdCard, SlidersHorizontal,
  Handshake, Receipt, FileBarChart
} from "lucide-react";
import Link from "next/link";
import SpotlightCard from "@/components/ui/SpotlightCard";

function CountdownBadge({ deadline }: { deadline: any }) {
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
      <span className="flex items-center gap-1 text-rose-600 bg-rose-50 border border-rose-200 rounded-full px-2.5 py-0.5 text-xs font-semibold shrink-0">
        <Clock size={11} />
        Window closed
      </span>
    );
  }

  const minutes = Math.floor(remaining / 60000);
  const seconds = Math.floor((remaining % 60000) / 1000);
  const display = `${minutes}:${String(seconds).padStart(2, "0")}`;
  const isUrgent = remaining < 5 * 60 * 1000;

  return (
    <span className={`flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums shrink-0 ${isUrgent
      ? "text-rose-600 bg-rose-50 border border-rose-200"
      : "text-amber-700 bg-amber-50 border border-amber-200"
      }`}>
      <Clock size={11} />
      {display} left
    </span>
  );
}

const ALL_TIME_RANGE = resolveRange("ALL");

export default function HomePage() {
  const { user, role, loading, getIdToken } = useAuth();
  const [mounted, setMounted] = useState(false);
  const { isAuthorized } = useProtectedRoute(["admin", "employee"]);

  const { leads } = useLeads((role as "admin" | "employee") ?? null, user?.uid);
  const { totals } = useFinancials(ALL_TIME_RANGE, role === "admin");
  const { totals: myDealsTotals } = useMyDeals(user?.uid, ALL_TIME_RANGE);

  const assignedLeads = leads.filter(l => l.status === "ASSIGNED");
  const [viewingLead, setViewingLead] = useState<any>(null);

  useEffect(() => {
    if (!loading && user) {
      const timer = setTimeout(() => setMounted(true), 50);
      return () => clearTimeout(timer);
    }
  }, [loading, user]);

  if (loading || !user || !isAuthorized) {
    return <FullPageSpinner />;
  }

  const newLeadsCount = leads.filter(l => l.status === "NEW").length;
  const activePipelineCount = leads.filter(l => l.status !== "CLOSED_WON" && l.status !== "CLOSED_LOST" && l.status !== "NOT_INTERESTED").length;
  const adminConversionRate = leads.length > 0 ? ((totals.dealCount / leads.length) * 100).toFixed(1) : "0.0";

  const empActiveCount = leads.filter(l => l.status !== "CLOSED_WON" && l.status !== "CLOSED_LOST" && l.status !== "NOT_INTERESTED").length;
  const empConversionRate = leads.length > 0 ? ((myDealsTotals.count / leads.length) * 100).toFixed(1) : "0.0";

  function getSparklinePaths(numValue: number, sparkType: "up" | "wave" | "steep" = "up") {
    if (!numValue || numValue <= 0) {
      // Neutral flat baseline when 0
      return {
        line: "M 0 34 L 240 34",
        area: "M 0 34 L 240 34 L 240 40 L 0 40 Z"
      };
    }
    // Dynamic upward rising trend when metric > 0
    if (sparkType === "wave") {
      return {
        line: "M 0 30 Q 60 34, 120 18 T 190 14 T 240 6",
        area: "M 0 30 Q 60 34, 120 18 T 190 14 T 240 6 L 240 40 L 0 40 Z"
      };
    }
    if (sparkType === "steep") {
      return {
        line: "M 0 34 Q 50 20, 110 22 T 180 10 T 240 4",
        area: "M 0 34 Q 50 20, 110 22 T 180 10 T 240 4 L 240 40 L 0 40 Z"
      };
    }
    return {
      line: "M 0 32 Q 40 26, 80 18 T 160 12 T 240 6",
      area: "M 0 32 Q 40 26, 80 18 T 160 12 T 240 6 L 240 40 L 0 40 Z"
    };
  }

  const adminRevSpark = getSparklinePaths(totals.totalRevenue, "up");
  const adminPipeSpark = getSparklinePaths(activePipelineCount, "wave");
  const adminConvSpark = getSparklinePaths(totals.dealCount, "steep");

  const empLeadSpark = getSparklinePaths(empActiveCount, "up");
  const empRevSpark = getSparklinePaths(myDealsTotals.revenue, "wave");
  const empWinSpark = getSparklinePaths(myDealsTotals.count, "steep");

  const stats = role === "admin"
    ? [
      {
        label: "Total Revenue",
        value: formatMoney(totals.totalRevenue),
        trend: `${totals.dealCount} Closed Deals`,
        badge: `${formatMoney(totals.grossProfit)} Profit`,
        icon: DollarSign,
        glowClass: "bg-emerald-500",
        iconContainerClass: "bg-emerald-50 border-emerald-100/80 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white",
        iconClass: "text-emerald-600 group-hover:text-white transition-colors",
        dotClass: totals.totalRevenue > 0 ? "bg-emerald-500" : "bg-slate-300",
        badgeClass: "bg-emerald-50/80 text-emerald-700 border-emerald-200/50",
        sparklineColor: totals.totalRevenue > 0 ? "#10B981" : "#94A3B8",
        sparklinePath: adminRevSpark.line,
        sparklineAreaPath: adminRevSpark.area
      },
      {
        label: "Active Pipeline",
        value: String(activePipelineCount),
        trend: `${newLeadsCount} New Incoming`,
        badge: `${assignedLeads.length} In Review`,
        icon: Target,
        glowClass: "bg-blue-500",
        iconContainerClass: "bg-blue-50 border-blue-100/80 text-blue-600 group-hover:bg-blue-600 group-hover:text-white",
        iconClass: "text-blue-600 group-hover:text-white transition-colors",
        dotClass: activePipelineCount > 0 ? "bg-blue-500" : "bg-slate-300",
        badgeClass: "bg-blue-50/80 text-blue-700 border-blue-200/50",
        sparklineColor: activePipelineCount > 0 ? "#3B82F6" : "#94A3B8",
        sparklinePath: adminPipeSpark.line,
        sparklineAreaPath: adminPipeSpark.area
      },
      {
        label: "Conversion Rate",
        value: `${adminConversionRate}%`,
        trend: `${totals.dealCount} Deals Won`,
        badge: `${leads.length} Total Leads`,
        icon: TrendingUp,
        glowClass: "bg-violet-500",
        iconContainerClass: "bg-violet-50 border-violet-100/80 text-violet-600 group-hover:bg-violet-600 group-hover:text-white",
        iconClass: "text-violet-600 group-hover:text-white transition-colors",
        dotClass: totals.dealCount > 0 ? "bg-violet-500" : "bg-slate-300",
        badgeClass: "bg-violet-50/80 text-violet-700 border-violet-200/50",
        sparklineColor: totals.dealCount > 0 ? "#8B5CF6" : "#94A3B8",
        sparklinePath: adminConvSpark.line,
        sparklineAreaPath: adminConvSpark.area
      }
    ]
    : [
      {
        label: "My Active Leads",
        value: String(empActiveCount),
        trend: `${assignedLeads.length} Awaiting Acceptance`,
        badge: "In Progress",
        icon: Activity,
        glowClass: "bg-emerald-500",
        iconContainerClass: "bg-emerald-50 border-emerald-100/80 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white",
        iconClass: "text-emerald-600 group-hover:text-white transition-colors",
        dotClass: empActiveCount > 0 ? "bg-emerald-500" : "bg-slate-300",
        badgeClass: "bg-emerald-50/80 text-emerald-700 border-emerald-200/50",
        sparklineColor: empActiveCount > 0 ? "#10B981" : "#94A3B8",
        sparklinePath: empLeadSpark.line,
        sparklineAreaPath: empLeadSpark.area
      },
      {
        label: "My Closed Revenue",
        value: formatMoney(myDealsTotals.revenue),
        trend: `${myDealsTotals.count} Won Deals`,
        badge: `${formatMoney(myDealsTotals.profit)} Profit`,
        icon: DollarSign,
        glowClass: "bg-blue-500",
        iconContainerClass: "bg-blue-50 border-blue-100/80 text-blue-600 group-hover:bg-blue-600 group-hover:text-white",
        iconClass: "text-blue-600 group-hover:text-white transition-colors",
        dotClass: myDealsTotals.revenue > 0 ? "bg-blue-500" : "bg-slate-300",
        badgeClass: "bg-blue-50/80 text-blue-700 border-blue-200/50",
        sparklineColor: myDealsTotals.revenue > 0 ? "#3B82F6" : "#94A3B8",
        sparklinePath: empRevSpark.line,
        sparklineAreaPath: empRevSpark.area
      },
      {
        label: "My Win Rate",
        value: `${empConversionRate}%`,
        trend: `${myDealsTotals.count} Converted`,
        badge: `${leads.length} Assigned`,
        icon: TrendingUp,
        glowClass: "bg-violet-500",
        iconContainerClass: "bg-violet-50 border-violet-100/80 text-violet-600 group-hover:bg-violet-600 group-hover:text-white",
        iconClass: "text-violet-600 group-hover:text-white transition-colors",
        dotClass: myDealsTotals.count > 0 ? "bg-violet-500" : "bg-slate-300",
        badgeClass: "bg-violet-50/80 text-violet-700 border-violet-200/50",
        sparklineColor: myDealsTotals.count > 0 ? "#8B5CF6" : "#94A3B8",
        sparklinePath: empWinSpark.line,
        sparklineAreaPath: empWinSpark.area
      }
    ];

  const features = role === "admin"
    ? [
      {
        name: "Lead Management",
        icon: Target,
        href: "/admin/leads?filter=active",
        description: "View and distribute incoming leads to employees.",
        color: "from-[#da8cff] to-[#9a55ff]",
        subfields: [
          { name: "Active Leads", href: "/admin/leads?filter=active", icon: ListChecks, badge: `${activePipelineCount}` },
          { name: "New Leads", href: "/admin/leads?filter=new", icon: PlusCircle, badge: `${newLeadsCount}` },
          { name: "Closed Leads", href: "/admin/leads?filter=closed", icon: CheckCircle2, badge: `${totals.dealCount}` },
        ]
      },
      {
        name: "Employee Hub",
        icon: Users,
        href: "/admin/employees/directory",
        description: "Manage team priorities, active quotas, and workloads.",
        color: "from-[#84d9d2] to-[#07cdae]",
        subfields: [
          { name: "Directory", href: "/admin/employees/directory", icon: IdCard, badge: "Team" },
          { name: "Priority Rules", href: "/admin/employees/priority", icon: SlidersHorizontal, badge: "Rules" },
          { name: "Quotas", href: "/admin/employees/priority", icon: Briefcase, badge: "Active" },
        ]
      },
      {
        name: "Financial Reports",
        icon: TrendingUp,
        href: "/admin/financials/reports",
        description: "Track total revenue, expense sheets, and net ROI.",
        color: "from-[#90caf9] to-[#047edf]",
        subfields: [
          { name: "Closed Deals", href: "/admin/financials/deals", icon: Handshake, badge: `${totals.dealCount}` },
          { name: "Expenses", href: "/admin/financials/expenses", icon: Receipt, badge: "Office" },
          { name: "Reports", href: "/admin/financials/reports", icon: FileBarChart, badge: "P&L" },
        ]
      }
    ]
    : [
      {
        name: "My Workspace",
        icon: Target,
        href: "/employee/workspace/active",
        description: "Manage and follow up on your assigned customer leads.",
        color: "from-[#da8cff] to-[#9a55ff]",
        subfields: [
          { name: "Active Leads", href: "/employee/workspace/active", icon: ListChecks, badge: `${empActiveCount}` },
          { name: "Closed Leads", href: "/employee/workspace/closed", icon: CheckCircle2, badge: `${myDealsTotals.count}` },
          { name: "Pending", href: "/employee/workspace/pending", icon: Clock, badge: `${assignedLeads.length}` },
        ]
      },
      {
        name: "Closed Deals",
        icon: DollarSign,
        href: "/employee/performance/stats",
        description: "View commission summary and confirmed deal sheets.",
        color: "from-[#84d9d2] to-[#07cdae]",
        subfields: [
          { name: "My Stats", href: "/employee/performance/stats", icon: Activity, badge: "Stats" },
          { name: "Deal Sheets", href: "/employee/performance/stats", icon: Handshake, badge: `${myDealsTotals.count}` },
          { name: "Commission", href: "/employee/performance/stats", icon: DollarSign, badge: "Earned" },
        ]
      },
      {
        name: "Pending Follow-ups",
        icon: Clock,
        href: "/employee/workspace/pending",
        description: "Stay ahead of your scheduled client calls and messages.",
        color: "from-[#90caf9] to-[#047edf]",
        subfields: [
          { name: "Calls Due", href: "/employee/workspace/pending", icon: Clock, badge: "Due" },
          { name: "Follow-ups", href: "/employee/workspace/pending", icon: Target, badge: "Active" },
          { name: "Workspace", href: "/employee/workspace/active", icon: Briefcase, badge: "Open" },
        ]
      }
    ];

  return (
    <div className={`space-y-6 transition-all duration-500 ease-out ${mounted ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"
      }`}>

      {/* Action Required Section for Employees */}
      {role === "employee" && assignedLeads.length > 0 && (
        <div className="rounded-2xl border border-amber-200/60 bg-amber-50/40 p-5 shadow-xs">
          <div className="flex items-center gap-2 mb-3">
            <AlertTriangle className="text-amber-500 shrink-0" size={18} />
            <h2 className="text-sm font-bold text-slate-900">Action Required: New Assigned Leads</h2>
          </div>
          <div className="space-y-2">
            {assignedLeads.map(lead => (
              <div
                key={lead.id}
                onClick={() => setViewingLead(lead)}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-white rounded-xl border border-slate-100 shadow-xs hover:border-[#9a55ff]/40 transition-all cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h4 className="font-semibold text-slate-900 text-xs sm:text-sm">{lead.name}</h4>
                    <span className="bg-blue-50 text-blue-700 border border-blue-100 rounded-md px-1.5 py-0.5 text-[10px] font-semibold">
                      Assigned
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Source: <span className="font-medium text-slate-700 capitalize">{lead.source.replace(/_/g, " ").toLowerCase()}</span>
                    {lead.campaignName && (
                      <> • Campaign: <span className="font-medium text-slate-700">{lead.campaignName}</span></>
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0 justify-between sm:justify-end">
                  {lead.acceptDeadlineAt && (
                    <CountdownBadge deadline={lead.acceptDeadlineAt} />
                  )}
                  <button
                    onClick={(e) => { e.stopPropagation(); setViewingLead(lead); }}
                    className="rounded-lg bg-[#9a55ff] hover:bg-[#8944ef] text-white text-xs px-3 py-1.5 font-medium transition-colors"
                  >
                    Review & Accept
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Top 3 Metric Cards - Executive Modern Design */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {stats.map((stat, i) => (
          <div
            key={i}
            className="group relative rounded-3xl p-6 bg-white border border-slate-200/70 shadow-[0_4px_24px_-4px_rgba(0,0,0,0.04),0_1px_2px_rgba(0,0,0,0.02)] hover:shadow-[0_18px_38px_-6px_rgba(0,0,0,0.08)] hover:-translate-y-1 transition-all duration-300 overflow-hidden flex flex-col justify-between"
          >
            {/* Ambient Luminous Corner Glow */}
            <div className={`absolute -top-10 -right-10 w-36 h-36 rounded-full blur-3xl opacity-35 group-hover:opacity-70 group-hover:scale-125 transition-all duration-500 pointer-events-none ${stat.glowClass}`} />

            {/* Top Row: Label & Floating Icon */}
            <div className="flex items-start justify-between z-10 mb-2">
              <div>
                <span className="text-[11px] font-bold tracking-wider uppercase text-slate-400">
                  {stat.label}
                </span>
                <div className="mt-1 text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                  {stat.value}
                </div>
              </div>

              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center border shadow-xs transition-all duration-300 group-hover:scale-105 ${stat.iconContainerClass}`}>
                <stat.icon size={22} className={stat.iconClass} />
              </div>
            </div>

            {/* Micro Sparkline */}
            <div className="my-2 z-10">
              <svg className="w-full h-8 overflow-visible" viewBox="0 0 240 40" fill="none">
                <defs>
                  <linearGradient id={`spark-grad-${i}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={stat.sparklineColor} stopOpacity="0.3" />
                    <stop offset="100%" stopColor={stat.sparklineColor} stopOpacity="0.0" />
                  </linearGradient>
                </defs>
                <path
                  d={stat.sparklineAreaPath}
                  fill={`url(#spark-grad-${i})`}
                />
                <path
                  d={stat.sparklinePath}
                  stroke={stat.sparklineColor}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>

            {/* Bottom Row: Breakdown & Badge */}
            <div className="pt-3 border-t border-slate-100/90 flex items-center justify-between gap-2 z-10">
              <div className="flex items-center gap-1.5 text-xs text-slate-600 font-medium">
                <span className={`w-1.5 h-1.5 rounded-full animate-pulse ${stat.dotClass}`} />
                <span>{stat.trend}</span>
              </div>
              {stat.badge && (
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${stat.badgeClass}`}>
                  {stat.badge}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Main Feature Cards with Folder Shape Subfields in Pairs of 3 */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-7">
        {features.map((feature, i) => (
          <div key={i} className="flex flex-col gap-4">
            {/* Parent Feature Card with uniform height for perfect alignment */}
            <Link href={feature.href} className="group block">
              <SpotlightCard
                spotlightColor="rgba(16, 185, 129, 0.16)"
                className="p-6 h-[175px] flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_30px_rgba(16,185,129,0.08)]"
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100/80">
                    <feature.icon size={18} />
                  </div>
                  <ChevronRight size={16} className="text-slate-300 group-hover:text-emerald-500 group-hover:translate-x-0.5 transition-all" />
                </div>
                <div>
                  <h3 className="font-semibold text-slate-800 text-sm mb-1.5 group-hover:text-emerald-600 transition-colors">
                    {feature.name}
                  </h3>
                  <p className="text-xs text-slate-500 leading-relaxed line-clamp-2">
                    {feature.description}
                  </p>
                </div>
              </SpotlightCard>
            </Link>

            {/* Folder Shape Subfield Square Cards with SpotlightCard hover effect */}
            <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
              {feature.subfields.map((sub, sIdx) => (
                <Link
                  key={sIdx}
                  href={sub.href}
                  className="group/folder block"
                >
                  <SpotlightCard
                    spotlightColor="rgba(16, 185, 129, 0.18)"
                    className="aspect-square rounded-2xl p-3 flex flex-col justify-between items-center text-center shadow-[0_2px_8px_-2px_rgba(0,0,0,0.03)] hover:shadow-[0_10px_25px_-4px_rgba(16,185,129,0.12)] hover:-translate-y-1 transition-all duration-200"
                  >
                    {/* Folder Tab Aesthetic Header */}
                    <div className="w-full flex items-center justify-between z-10">
                      <div className="flex items-center gap-1">
                        <div className="w-4 h-1.5 rounded-full bg-slate-200 group-hover/folder:bg-emerald-400 transition-colors" />
                        <div className="w-1.5 h-1.5 rounded-full bg-slate-200 group-hover/folder:bg-emerald-300 transition-colors" />
                      </div>
                      {sub.badge && (
                        <span className="text-[9px] font-bold text-slate-400 group-hover/folder:text-emerald-600 bg-slate-50 group-hover/folder:bg-emerald-50 px-1.5 py-0.5 rounded-md border border-slate-100 group-hover/folder:border-emerald-100 transition-colors truncate max-w-[45px]">
                          {sub.badge}
                        </span>
                      )}
                    </div>

                    {/* Folder Center Icon */}
                    <div className="w-8 h-8 rounded-xl bg-slate-50 border border-slate-100/80 flex items-center justify-center text-slate-600 group-hover/folder:bg-emerald-50 group-hover/folder:border-emerald-200 group-hover/folder:text-emerald-600 group-hover/folder:scale-110 transition-all duration-200 z-10">
                      <sub.icon size={15} />
                    </div>

                    {/* Subfield Label */}
                    <div className="w-full z-10">
                      <span className="block text-[11px] font-semibold text-slate-700 group-hover/folder:text-emerald-600 transition-colors truncate leading-tight">
                        {sub.name}
                      </span>
                    </div>
                  </SpotlightCard>
                </Link>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Footer info */}
      <footer className="pt-6 pb-2 text-center text-xs text-slate-400">
        <p>&copy; {new Date().getFullYear()} Leadway CRM. Built with Purple Template Architecture.</p>
      </footer>

      {viewingLead && (
        <LeadDetailModal
          lead={leads.find((l) => l.id === viewingLead.id) || viewingLead}
          onClose={() => setViewingLead(null)}
          getIdToken={getIdToken}
          userRole={role as "employee" | "admin"}
        />
      )}
    </div>
  );
}