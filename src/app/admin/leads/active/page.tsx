"use client";

import { useState, useMemo } from "react";
import { useAuth } from "@/context/AuthContext";
import { useProtectedRoute } from "@/hooks/useProtectedRoute";
import { useLeads, type Lead } from "@/hooks/useLeads";
import { useEmployees } from "@/hooks/useEmployees";
import { LEAD_STATUS_LABELS, type LeadStatus } from "@/lib/leadStatus";
import { Filter, Search } from "lucide-react";
import { SelectPill, SelectOption } from "@/app/admin/SelectPill";
import { LeadSection, Banner, FullPageSpinner } from "@/components/admin/AdminShared";
import { AssignModal } from "@/components/admin/AssignModal";
import { LeadDetailModal } from "@/components/LeadDetailModal";
import { resolveRange, RANGE_LABELS, type RangeKey, withinRange } from "@/lib/dates";

export default function ActiveLeadsPage() {
  const { user, role, loading: authLoading, getIdToken } = useAuth();
  useProtectedRoute(["admin"]);
  const isAdmin = role === "admin";
  const { leads, loading: leadsLoading, error: leadsError } = useLeads(isAdmin ? "admin" : null);
  const { employees, error: employeesError } = useEmployees(isAdmin);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [employeeFilter, setEmployeeFilter] = useState("ALL");
  const [periodFilter, setPeriodFilter] = useState<RangeKey>("ALL");

  const [assigningLead, setAssigningLead] = useState<Lead | null>(null);
  const [viewingLead, setViewingLead] = useState<Lead | null>(null);
  const [banner, setBanner] = useState<{ tone: "error" | "success"; text: string } | null>(null);

  const employeeName = (uid: string | null | undefined) => employees.find((e) => e.uid === uid)?.name;

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const range = resolveRange(periodFilter);
    
    return leads.filter((lead) => {
      // Must be an active lead (not new, not closed)
      if (["NEW", "CLOSED_WON", "CLOSED_LOST", "NOT_INTERESTED"].includes(lead.status)) return false;
      
      // Period filter
      if (!withinRange(lead.createdAt, range)) return false;
      
      if (statusFilter !== "ALL" && lead.status !== statusFilter) return false;
      if (employeeFilter !== "ALL") {
        if (employeeFilter === "UNASSIGNED") {
          if (lead.assignedUserId) return false;
        } else if (lead.assignedUserId !== employeeFilter) {
          return false;
        }
      }
      if (q) {
        const haystack = [lead.name, lead.phone, lead.email, lead.city].filter(Boolean).join(" ").toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [leads, searchQuery, statusFilter, employeeFilter, periodFilter]);

  if (authLoading || leadsLoading) return <FullPageSpinner />;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-800 tracking-tight">Active Leads</h1>
          <p className="text-xs text-slate-500 mt-0.5">View and manage leads currently being worked by the team.</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200/50">
            {filteredLeads.length} active leads
          </span>
        </div>
      </div>

      {/* Filter Toolbar Card */}
      <div className="flex flex-col lg:flex-row gap-3 bg-white p-4 rounded-2xl border border-slate-100 shadow-[0_2px_15px_rgba(0,0,0,0.03)]">
        <div className="relative flex-1 lg:max-w-xs flex items-center">
          <Search className="pointer-events-none absolute left-3 text-slate-400" size={15} />
          <input
            type="text"
            placeholder="Search leads by name, phone, city..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-50/50 border border-slate-200/80 rounded-xl pl-9 pr-4 py-2.5 text-xs text-slate-800 focus:ring-2 focus:ring-emerald-500/10 focus:border-emerald-500 outline-none transition-all placeholder:text-slate-400"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 flex-1 justify-start lg:justify-end">
          <SelectPill label="Period" value={periodFilter} onChange={(v) => setPeriodFilter(v as RangeKey)}>
            {(Object.keys(RANGE_LABELS) as RangeKey[]).map((key) => (
              <SelectOption key={key} value={key}>{RANGE_LABELS[key]}</SelectOption>
            ))}
          </SelectPill>
          <SelectPill label="Status" value={statusFilter} onChange={setStatusFilter}>
            <SelectOption value="ALL">All statuses</SelectOption>
            {(Object.keys(LEAD_STATUS_LABELS) as LeadStatus[]).map((status) => (
              <SelectOption key={status} value={status}>{LEAD_STATUS_LABELS[status]}</SelectOption>
            ))}
          </SelectPill>
          <SelectPill label="Assignee" value={employeeFilter} onChange={setEmployeeFilter}>
            <SelectOption value="ALL">All assignees</SelectOption>
            <SelectOption value="UNASSIGNED">Unassigned</SelectOption>
            {employees.map((emp) => (
              <SelectOption key={emp.uid} value={emp.uid}>{emp.name}</SelectOption>
            ))}
          </SelectPill>
        </div>
      </div>

      {(banner || leadsError || employeesError) && (
        <div className="space-y-2">
          {leadsError && <Banner tone="error" text={leadsError} />}
          {employeesError && <Banner tone="error" text={employeesError} />}
          {banner && <Banner tone={banner.tone} text={banner.text} onDismiss={() => setBanner(null)} />}
        </div>
      )}

      <div>
        <LeadSection
          title="Active Leads"
          leads={filteredLeads}
          actionText="View details"
          onLeadClick={(lead) => setViewingLead(lead)}
          onReassignClick={(lead) => setAssigningLead(lead)}
          employeeName={employeeName}
          emptyText="No active leads match your selected filters."
        />
      </div>

      {viewingLead && (
        <LeadDetailModal
          lead={leads.find((l) => l.id === viewingLead.id) || viewingLead}
          onClose={() => setViewingLead(null)}
          userRole={role as "admin" | "employee"}
          getIdToken={getIdToken}
          assigneeName={employeeName(viewingLead.assignedUserId)}
          onReassignRequest={isAdmin ? () => {
            const target = viewingLead;
            setViewingLead(null);
            setAssigningLead(target);
          } : undefined}
        />
      )}

      {assigningLead && (
        <AssignModal
          lead={assigningLead}
          employees={employees}
          onClose={() => setAssigningLead(null)}
          getIdToken={getIdToken}
          runAction={async (fn, success) => {
            try {
              const res = await fn();
              if (res.ok) setBanner({ tone: "success", text: success });
              else setBanner({ tone: "error", text: res.error || "Failed." });
              return res.ok;
            } catch {
              setBanner({ tone: "error", text: "Network error." });
              return false;
            }
          }}
        />
      )}
    </div>
  );
}

