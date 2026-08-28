"use client";

/**
 * Employee performance dossier.
 *
 * Everything here is derived from documents the directory page already holds —
 * the employee's leads and closed deals — rather than fetched per employee.
 * Same trade as `buildEmployeeMetrics`: right at a few hundred leads, replaced
 * by rollup documents when it isn't.
 */

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import type { Lead } from "@/hooks/useLeads";
import type { DealRecord } from "@/hooks/useFinancials";
import type { EmployeeMetrics } from "@/lib/metrics";
import { formatMoney } from "@/lib/money";
import { formatBusinessDate } from "@/lib/dates";
import { initialsOf } from "@/lib/leadDisplay";
import { X, Pencil, Users } from "lucide-react";
import {
  TealHeader,
  TealHeaderButton,
  HeaderPill,
  StatStrip,
  WonLost,
  LeadStatusPill,
} from "./employeeChrome";

type Tab = "leads" | "deals" | "activity";

const TH = "px-6 py-4 text-[11px] tracking-[0.9px] text-[#7e918f] uppercase";
const TD = "px-6 py-4 align-middle";

/** Most recent meaningful moment on a lead, for the activity timeline. */
function lastTouchAt(lead: Lead) {
  return lead.lastFollowUpAt ?? lead.lastActivityAt ?? lead.acceptedAt ?? lead.assignedAt ?? lead.createdAt;
}

function toMillis(value: { toMillis?: () => number; toDate?: () => Date } | undefined): number {
  if (!value) return 0;
  if (typeof value.toMillis === "function") return value.toMillis();
  const date = value.toDate?.();
  return date ? date.getTime() : 0;
}

export function EmployeeDetailModal({
  employee,
  leads,
  deals,
  onClose,
  onEdit,
}: {
  employee: EmployeeMetrics;
  leads: Lead[];
  deals: DealRecord[];
  onClose: () => void;
  onEdit: () => void;
}) {
  const [activeTab, setActiveTab] = useState<Tab>("leads");

  const ownLeads = useMemo(
    () =>
      leads
        .filter((l) => l.assignedUserId === employee.uid)
        .sort((a, b) => toMillis(lastTouchAt(b)) - toMillis(lastTouchAt(a))),
    [leads, employee.uid]
  );
  const ownDeals = useMemo(
    () => deals.filter((d) => d.userId === employee.uid),
    [deals, employee.uid]
  );

  useEffect(() => {
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "unset";
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const winRate = employee.assigned > 0 ? ((employee.closedWon / employee.assigned) * 100).toFixed(1) : "0.0";
  const acceptanceRate =
    employee.assigned > 0 ? ((employee.accepted / employee.assigned) * 100).toFixed(1) : "0.0";

  const tabs: Array<{ key: Tab; label: string; count: number }> = [
    { key: "leads", label: "Assigned Leads", count: ownLeads.length },
    { key: "deals", label: "Deals Closed", count: ownDeals.length },
    { key: "activity", label: "Activity", count: ownLeads.length },
  ];

  if (typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[110] flex items-center justify-center px-4 py-6 sm:px-6 sm:py-10">
      <div className="animate-modal-fade fixed inset-0 bg-[#1e3a38]/45" onClick={onClose} aria-hidden />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Employee: ${employee.name}`}
        className="animate-modal-pop relative z-10 grid max-h-full w-full max-w-[1120px] grid-cols-1 grid-rows-[auto_auto_auto_1fr] overflow-hidden rounded-2xl bg-white shadow-[0_26px_70px_rgba(18,54,52,0.32)]"
      >
        <TealHeader
          icon={<span className="text-base font-medium">{initialsOf(employee.name)}</span>}
          title={employee.name}
          titleExtras={
            <>
              <HeaderPill>{employee.status === "ACTIVE" ? "ACTIVE" : "INACTIVE"}</HeaderPill>
              <HeaderPill outlined>Priority {employee.priority}</HeaderPill>
            </>
          }
          subtitle={
            <span className="truncate">
              {employee.email} &nbsp;·&nbsp; {employee.jobTitle}
              {employee.createdAt && <> &nbsp;·&nbsp; Joined {formatBusinessDate(employee.createdAt)}</>}
            </span>
          }
          actions={
            <>
              <TealHeaderButton onClick={onEdit}>
                <Pencil size={15} />
                <span className="hidden sm:inline">Edit Details</span>
              </TealHeaderButton>
              <button
                onClick={onClose}
                aria-label="Close"
                className="flex h-9 w-9 items-center justify-center rounded-full transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <X size={19} />
              </button>
            </>
          }
        />

        <StatStrip
          dense
          cells={[
            { label: "Leads Handled", value: employee.assigned },
            { label: "Acceptance Rate", value: `${acceptanceRate}%` },
            { label: "Win Rate", value: `${winRate}%` },
            {
              label: "Missed Leads",
              value: (
                <span className={employee.missed > 0 ? "text-[#c2483a]" : undefined}>{employee.missed}</span>
              ),
            },
            { label: "Won / Lost", value: <WonLost won={employee.closedWon} lost={employee.lost} size="text-[21px]" /> },
            { label: "Profit Generated", value: formatMoney(employee.profit), accent: true },
          ]}
        />

        <div className="flex items-center gap-1 overflow-x-auto border-b border-[#dceae8] bg-white px-5 sm:px-7">
          {tabs.map((tab) => {
            const active = tab.key === activeTab;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                aria-current={active ? "page" : undefined}
                className={`mr-7 flex shrink-0 items-center gap-2.5 border-b-2 px-1 py-4 text-[15px] whitespace-nowrap transition-colors last:mr-0 ${
                  active ? "border-[#3f8f8a] text-[#2f7d78]" : "border-transparent text-[#6c7d7b] hover:text-[#2f7d78]"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`min-w-[24px] rounded-full px-2 py-0.5 text-center text-[12.5px] ${
                    active ? "bg-[#dcecea] text-[#2f7d78]" : "bg-[#eef5f4] text-[#7e918f]"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="teal-scrollbar min-h-0 overflow-y-auto bg-[#f3faf9] px-5 py-5 sm:px-7 sm:py-6">
          <div key={activeTab} className="animate-lead-tab">
            {activeTab === "leads" && <AssignedLeadsTable leads={ownLeads} />}
            {activeTab === "deals" && <DealsTable deals={ownDeals} />}
            {activeTab === "activity" && <ActivityTable leads={ownLeads} />}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

function TableShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-xl border border-[#e0eeec] bg-white">
      <div className="admin-table-scroll overflow-x-auto">{children}</div>
    </div>
  );
}

function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-[#cfe2e0] bg-white/70 p-10 text-center">
      <Users className="mx-auto mb-2 text-[#a9cfcc]" size={26} />
      <p className="text-[13.5px] text-[#7e918f]">{children}</p>
    </div>
  );
}

function AssignedLeadsTable({ leads }: { leads: Lead[] }) {
  if (leads.length === 0) return <EmptyState>No leads currently assigned to this employee.</EmptyState>;

  return (
    <TableShell>
      <table className="w-full min-w-[720px] border-collapse text-left">
        <thead className="border-b border-[#e0eeec] bg-[#f3faf9]">
          <tr>
            <th className={TH}>Lead Name</th>
            <th className={`${TH} text-center`}>Status</th>
            <th className={TH}>Source</th>
            <th className={`${TH} text-right`}>Last Touch</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#f0f6f5]">
          {leads.map((lead) => (
            <tr key={lead.id} className="transition-colors hover:bg-[#f7fbfa]">
              <td className={TD}>
                <div className="text-[15px] font-medium text-[#2b3a39]">{lead.name}</div>
                <div className="mt-0.5 text-[13px] text-[#9aacaa]">
                  {lead.phone || lead.email || "No contact info"}
                </div>
              </td>
              <td className={`${TD} text-center`}>
                <LeadStatusPill status={lead.status} />
              </td>
              <td className={TD}>
                <div className="text-[14px] text-[#3c4d4b]">
                  {lead.source === "MANUAL_ENTRY" ? "Manual Intake" : lead.source}
                </div>
                {lead.campaignName && (
                  <div className="mt-0.5 text-[13px] text-[#9aacaa]">{lead.campaignName}</div>
                )}
              </td>
              <td className={`${TD} text-right text-[14px] whitespace-nowrap text-[#5b6d6b]`}>
                {formatBusinessDate(lastTouchAt(lead))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableShell>
  );
}

function DealsTable({ deals }: { deals: DealRecord[] }) {
  if (deals.length === 0) return <EmptyState>No closed deals recorded for this employee yet.</EmptyState>;

  return (
    <TableShell>
      <table className="w-full min-w-[720px] border-collapse text-left">
        <thead className="border-b border-[#e0eeec] bg-[#f3faf9]">
          <tr>
            <th className={TH}>Customer</th>
            <th className={TH}>Package / Service</th>
            <th className={`${TH} text-right`}>Revenue</th>
            <th className={`${TH} text-right`}>Profit</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#f0f6f5]">
          {deals.map((deal) => (
            <tr key={deal.id} className="transition-colors hover:bg-[#f7fbfa]">
              <td className={TD}>
                <div className="text-[15px] font-medium text-[#2b3a39]">
                  {deal.customer?.name || "Customer"}
                </div>
                <div className="mt-0.5 text-[13px] text-[#9aacaa]">{deal.customer?.phone || "—"}</div>
              </td>
              <td className={`${TD} text-[14px] text-[#3c4d4b]`}>{deal.serviceDescription || "—"}</td>
              <td className={`${TD} text-right text-[14px] tabular-nums text-[#2b3a39]`}>
                {formatMoney(deal.amountReceived)}
              </td>
              <td className={`${TD} text-right text-[14px] font-medium tabular-nums text-[#2f7d78]`}>
                {formatMoney(deal.profit)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableShell>
  );
}

/**
 * Activity is reconstructed from each lead's own counters and timestamps.
 *
 * A true per-action feed would mean reading every lead's `events` subcollection,
 * which is a read per lead on a modal that opens from a table row. This shows
 * the same shape — who was touched, how often, how recently — from data already
 * in memory.
 */
function ActivityTable({ leads }: { leads: Lead[] }) {
  if (leads.length === 0) return <EmptyState>No activity recorded for this employee yet.</EmptyState>;

  return (
    <TableShell>
      <table className="w-full min-w-[720px] border-collapse text-left">
        <thead className="border-b border-[#e0eeec] bg-[#f3faf9]">
          <tr>
            <th className={TH}>Lead</th>
            <th className={`${TH} text-center`}>Stage</th>
            <th className={`${TH} text-right`}>Follow-ups</th>
            <th className={`${TH} text-right`}>Calls</th>
            <th className={`${TH} text-right`}>Last Touch</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#f0f6f5]">
          {leads.map((lead) => (
            <tr key={lead.id} className="transition-colors hover:bg-[#f7fbfa]">
              <td className={TD}>
                <div className="text-[15px] font-medium text-[#2b3a39]">{lead.name}</div>
                <div className="mt-0.5 text-[13px] text-[#9aacaa]">
                  {lead.phone || lead.email || "No contact info"}
                </div>
              </td>
              <td className={`${TD} text-center`}>
                <LeadStatusPill status={lead.status} />
              </td>
              <td className={`${TD} text-right text-[15px] tabular-nums text-[#2b3a39]`}>
                {lead.followUpCount ?? 0}
              </td>
              <td className={`${TD} text-right text-[15px] tabular-nums text-[#2b3a39]`}>
                {lead.callCount ?? 0}
              </td>
              <td className={`${TD} text-right text-[14px] whitespace-nowrap text-[#5b6d6b]`}>
                {formatBusinessDate(lastTouchAt(lead))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableShell>
  );
}
