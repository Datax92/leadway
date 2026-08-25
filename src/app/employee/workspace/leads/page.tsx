"use client";

import { useState, useMemo } from "react";
import { useAuth } from "@/context/AuthContext";
import { useProtectedRoute } from "@/hooks/useProtectedRoute";
import { useLeads, type Lead } from "@/hooks/useLeads";
import { Search } from "lucide-react";
import { Banner, FullPageSpinner, LeadSection } from "@/components/admin/AdminShared";
import { LeadDetailModal } from "@/components/LeadDetailModal";

export default function MyLeadsPage() {
  const { role, loading: authLoading, getIdToken, user } = useAuth();
  useProtectedRoute(["employee"]);
  const { leads, loading: leadsLoading, error: leadsError } = useLeads(user?.uid ? "employee" : null, user?.uid);

  const [searchQuery, setSearchQuery] = useState("");
  const [viewingLead, setViewingLead] = useState<Lead | null>(null);

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return leads.filter((lead) => {
      if (q) {
        const haystack = [lead.name, lead.phone, lead.email, lead.city].filter(Boolean).join(" ").toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [leads, searchQuery]);

  const activeLeads = filteredLeads.filter((l) => !["NEW", "CLOSED_WON", "CLOSED_LOST", "NOT_INTERESTED", "UNASSIGNED_NO_CAPACITY"].includes(l.status));
  const closedLeads = filteredLeads.filter((l) => ["CLOSED_WON", "CLOSED_LOST", "NOT_INTERESTED"].includes(l.status));

  if (authLoading || leadsLoading) return <FullPageSpinner />;

  return (
    <div className="page-enter flex flex-col min-h-screen bg-background p-4 sm:p-6 lg:p-8 space-y-6">
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-bold text-slate-900">My Leads</h1>
        <p className="text-sm text-slate-500">View and manage your assigned active and closed leads.</p>
      </div>

      <div className="flex flex-col lg:flex-row gap-4 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" size={16} />
          <input
            type="search"
            placeholder="Search my leads..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-10 pr-4 py-2 text-sm text-slate-900 focus:ring-2 focus:ring-primary outline-none"
          />
        </div>
      </div>

      {leadsError && (
        <div className="space-y-2">
          <Banner tone="error" text={leadsError} />
        </div>
      )}

      <div className="space-y-10">
        <LeadSection
          title="Active leads"
          subtitle="Leads currently in your pipeline."
          leads={activeLeads}
          actionText="Work lead"
          onLeadClick={(lead) => setViewingLead(lead)}
          emptyText="No active leads right now."
          employeeName={() => user?.email?.split('@')[0] || "Me"}
        />

        {closedLeads.length > 0 && (
          <LeadSection
            title="Closed leads"
            subtitle="Won, lost, or marked not interested."
            leads={closedLeads}
            actionText="View history"
            onLeadClick={(lead) => setViewingLead(lead)}
            employeeName={() => user?.email?.split('@')[0] || "Me"}
          />
        )}
      </div>

      {viewingLead && (
        <LeadDetailModal
          lead={leads.find((l) => l.id === viewingLead.id) || viewingLead}
          onClose={() => setViewingLead(null)}
          getIdToken={getIdToken}
          userRole="employee"
        />
      )}
    </div>
  );
}

