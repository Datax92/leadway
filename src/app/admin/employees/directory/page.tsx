"use client";

/**
 * Employee Directory — teal rebuild against the approved design.
 *
 * Full-bleed like the leads workspace: teal identity bar, a divided figure
 * strip, a search + segmented filter row, then the roster table. Creation and
 * editing go through the same `createEmployee` / `updateEmployee` actions as
 * before.
 */

import { useMemo, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { useProtectedRoute } from "@/hooks/useProtectedRoute";
import { useEmployees } from "@/hooks/useEmployees";
import { useLeads } from "@/hooks/useLeads";
import { useFinancials } from "@/hooks/useFinancials";
import { buildEmployeeMetrics, type EmployeeMetrics } from "@/lib/metrics";
import { formatMoney } from "@/lib/money";
import { initialsOf } from "@/lib/leadDisplay";
import { updateEmployee, recalculateEmployeePriorities } from "@/lib/clientActions";
import { JOB_TITLES } from "@/lib/constants/roles";
import { MAX_PRIORITY } from "@/lib/constants/distribution";
import { DEFAULT_KPI_TARGETS, KPI_METRICS, KPI_METRIC_LABELS, type KpiTargets } from "@/lib/kpi";
import { Banner, FullPageSpinner } from "@/components/admin/AdminShared";
import { Modal } from "@/components/ui/Modal";
import { LabelledInput } from "@/components/admin/AdminShared";
import { Search, Plus, Users, RefreshCw } from "lucide-react";
import {
  TealHeader,
  TealHeaderButton,
  StatStrip,
  WonLost,
  EmployeeStatePill,
} from "@/components/employees/employeeChrome";
import { AddEmployeeModal } from "@/components/employees/AddEmployeeModal";
import { EmployeeDetailModal } from "@/components/employees/EmployeeDetailModal";

type StatusFilter = "ALL" | "ACTIVE" | "INACTIVE";

const FILTERS: Array<{ key: StatusFilter; label: string }> = [
  { key: "ALL", label: "All" },
  { key: "ACTIVE", label: "Active" },
  { key: "INACTIVE", label: "Inactive" },
];

const TH = "px-6 py-4 text-[11px] tracking-[0.9px] text-[#7e918f] uppercase";
const TD = "px-6 py-5 align-middle";

export default function EmployeeDirectoryPage() {
  const { role, loading: authLoading, getIdToken } = useAuth();
  useProtectedRoute(["admin"]);
  const isAdmin = role === "admin";

  const { employees, loading: empLoading, error: empError } = useEmployees(isAdmin);
  const { leads, loading: leadsLoading } = useLeads(isAdmin ? "admin" : null);
  const { allDeals } = useFinancials({ key: "ALL", from: null, to: null, label: "ALL" }, isAdmin);

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("ALL");
  const [addOpen, setAddOpen] = useState(false);
  const [selected, setSelected] = useState<EmployeeMetrics | null>(null);
  const [editing, setEditing] = useState<EmployeeMetrics | null>(null);
  const [banner, setBanner] = useState<{ tone: "error" | "success"; text: string } | null>(null);

  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editPassword, setEditPassword] = useState("");
  const [editPriority, setEditPriority] = useState(MAX_PRIORITY);
  const [editJobTitle, setEditJobTitle] = useState<string>(JOB_TITLES[0]);
  const [editTargets, setEditTargets] = useState<KpiTargets>(DEFAULT_KPI_TARGETS);
  const [busy, setBusy] = useState(false);
  const [recalculating, setRecalculating] = useState(false);

  const metrics = useMemo(
    () => buildEmployeeMetrics(employees, leads, allDeals),
    [employees, leads, allDeals]
  );

  const searched = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return metrics;
    return metrics.filter(
      (e) =>
        e.name.toLowerCase().includes(q) ||
        e.email.toLowerCase().includes(q) ||
        e.jobTitle.toLowerCase().includes(q)
    );
  }, [metrics, query]);

  const visible = useMemo(() => {
    const rows =
      filter === "ALL"
        ? searched
        : searched.filter((e) => (filter === "ACTIVE" ? e.status === "ACTIVE" : e.status !== "ACTIVE"));
    return [...rows].sort((a, b) => a.name.localeCompare(b.name));
  }, [searched, filter]);

  // Totals describe the whole roster, not the current filter — a headline that
  // moved when you clicked "Inactive" would read as the team having shrunk.
  const totals = useMemo(() => {
    const handled = metrics.reduce((sum, e) => sum + e.assigned, 0);
    const won = metrics.reduce((sum, e) => sum + e.closedWon, 0);
    return {
      members: metrics.length,
      handled,
      winRate: handled > 0 ? Math.round((won / handled) * 100) : 0,
      profit: metrics.reduce((sum, e) => sum + e.profit, 0),
    };
  }, [metrics]);

  const openEdit = (emp: EmployeeMetrics) => {
    // Close the dossier first. It renders at z-110 and the edit form at z-100,
    // so leaving both open puts the form behind the dossier's own backdrop and
    // nothing in it can be clicked.
    setSelected(null);
    setEditing(emp);
    setEditName(emp.name);
    setEditEmail(emp.email);
    setEditPassword("");
    setEditPriority(emp.priority);
    setEditJobTitle(emp.jobTitle);
    setEditTargets({ ...DEFAULT_KPI_TARGETS, ...emp.targets });
  };

  /**
   * Re-ranks the lane from this month's KPIs. Only employees left on automatic
   * move; anyone whose priority an admin has set by hand keeps it.
   */
  const runRecalculation = async () => {
    setRecalculating(true);
    setBanner(null);
    try {
      const res = await recalculateEmployeePriorities(await getIdToken());
      if (res.ok) {
        const moved = res.data?.changes.length ?? 0;
        setBanner({
          tone: "success",
          text:
            moved === 0
              ? `Priorities recalculated — the lane order is unchanged (${res.data?.evaluated ?? 0} on automatic).`
              : `Priorities recalculated — ${moved} employee${moved === 1 ? "" : "s"} moved.`,
        });
      } else {
        setBanner({ tone: "error", text: res.error || "Could not recalculate priorities." });
      }
    } catch {
      setBanner({ tone: "error", text: "Network error." });
    } finally {
      setRecalculating(false);
    }
  };

  const submitEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    try {
      const res = await updateEmployee(await getIdToken(), editing.uid, {
        name: editName !== editing.name ? editName : undefined,
        email: editEmail !== editing.email ? editEmail : undefined,
        password: editPassword || undefined,
        priority: editPriority !== editing.priority ? editPriority : undefined,
        jobTitle: editJobTitle !== editing.jobTitle ? editJobTitle : undefined,
        targets: editTargets,
      });
      if (res.ok) {
        setBanner({ tone: "success", text: "Employee updated." });
        setEditing(null);
        setSelected(null);
      } else {
        setBanner({ tone: "error", text: res.error || "Could not update the employee." });
      }
    } catch {
      setBanner({ tone: "error", text: "Network error." });
    } finally {
      setBusy(false);
    }
  };

  if (authLoading || empLoading || leadsLoading) return <FullPageSpinner />;

  return (
    // Full-bleed: cancels the <main> padding so the teal bar meets the chrome.
    <div className="-m-6 min-h-full bg-[#e9f1f0] text-[#2b3a39] md:-m-8">
      <TealHeader
        icon={<Users size={24} />}
        eyebrow="Directory"
        title="Employee Directory"
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <TealHeaderButton onClick={runRecalculation} disabled={recalculating}>
              <RefreshCw
                size={16}
                strokeWidth={2.2}
                className={recalculating ? "animate-spin" : undefined}
              />
              <span>{recalculating ? "Recalculating…" : "Recalculate Priority"}</span>
            </TealHeaderButton>
            <TealHeaderButton onClick={() => setAddOpen(true)}>
              <Plus size={17} strokeWidth={2.2} />
              <span>New Employee</span>
            </TealHeaderButton>
          </div>
        }
      />

      <StatStrip
        cells={[
          { label: "Team Members", value: totals.members },
          { label: "Leads Handled", value: totals.handled },
          { label: "Win Rate", value: `${totals.winRate}%` },
          { label: "Profit Generated", value: formatMoney(totals.profit) },
        ]}
      />

      {/* Search + segmented status filter */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-5 sm:px-[26px]">
        <div className="flex min-w-0 flex-1 items-center gap-2.5 rounded-full border border-[#dceae8] bg-white px-5 py-3 sm:max-w-[520px]">
          <Search size={18} className="shrink-0 text-[#7e918f]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search employees..."
            aria-label="Search employees by name, email or role"
            className="min-w-0 flex-1 bg-transparent text-[15px] text-[#2b3a39] outline-none placeholder:text-[#9aacaa]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5" role="tablist" aria-label="Filter by status">
          {FILTERS.map(({ key, label }) => {
            const active = filter === key;
            return (
              <button
                key={key}
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(key)}
                className={`shrink-0 rounded-full border px-6 py-2.5 text-[15px] transition-colors ${
                  active
                    ? "border-[#4f9c99] bg-[#4f9c99] text-white"
                    : "border-[#cfe2e0] bg-white text-[#5b6d6b] hover:border-[#8cc3bf]"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {(banner || empError) && (
        <div className="px-5 pb-2 sm:px-[26px]">
          {empError && <Banner tone="error" text={empError} />}
          {banner && <Banner tone={banner.tone} text={banner.text} onDismiss={() => setBanner(null)} />}
        </div>
      )}

      {/* Roster */}
      <div className="px-5 pb-8 sm:px-[26px]">
        <div className="overflow-hidden rounded-2xl border border-[#e0eeec] bg-white">
          <div className="admin-table-scroll overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse text-left">
              <thead className="border-b border-[#e0eeec] bg-[#f3faf9]">
                <tr>
                  <th className={TH}>Employee</th>
                  <th className={`${TH} text-center`}>Status</th>
                  <th className={`${TH} text-center`}>Handled</th>
                  <th className={`${TH} text-center`}>Won / Lost</th>
                  <th className={`${TH} text-right`}>Profit Generated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f0f6f5]">
                {visible.map((emp) => (
                  <tr
                    key={emp.uid}
                    onClick={() => setSelected(emp)}
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelected(emp);
                      }
                    }}
                    aria-label={`Open ${emp.name}`}
                    className="cursor-pointer transition-colors hover:bg-[#f7fbfa] focus-visible:bg-[#f3faf9] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#4f9c99]"
                  >
                    <td className={TD}>
                      <div className="flex items-center gap-4">
                        <span
                          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-[#a9cfcc] bg-white text-[14px] font-medium text-[#4a5c5a]"
                          aria-hidden
                        >
                          {initialsOf(emp.name)}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-[16px] font-medium text-[#2b3a39]">
                            {emp.name}
                          </span>
                          <span className="mt-0.5 block truncate text-[13.5px] text-[#7e918f]">
                            {emp.email}
                          </span>
                        </span>
                      </div>
                    </td>
                    <td className={`${TD} text-center`}>
                      <EmployeeStatePill status={emp.status} />
                    </td>
                    <td className={`${TD} text-center text-[18px] font-semibold tabular-nums text-[#2b3a39]`}>
                      {emp.assigned}
                    </td>
                    <td className={`${TD} text-center`}>
                      <WonLost won={emp.closedWon} lost={emp.lost} size="text-[18px]" />
                    </td>
                    <td
                      className={`${TD} text-right text-[17px] font-medium tabular-nums ${
                        emp.profit >= 0 ? "text-[#2f7d78]" : "text-[#c2483a]"
                      }`}
                    >
                      {formatMoney(emp.profit)}
                    </td>
                  </tr>
                ))}

                {visible.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-6 py-14 text-center text-[14px] text-[#9aacaa]">
                      {query.trim()
                        ? `No team members match “${query.trim()}”.`
                        : "No team members in this filter."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="border-t border-[#f0f6f5] px-6 py-4 text-[13.5px] text-[#9aacaa]">
            {visible.length} of {metrics.length} team member{metrics.length === 1 ? "" : "s"} shown
          </div>
        </div>
      </div>

      {addOpen && (
        <AddEmployeeModal
          getIdToken={getIdToken}
          onClose={() => setAddOpen(false)}
          onCreated={(message) => {
            setAddOpen(false);
            setBanner({ tone: "success", text: message });
          }}
        />
      )}

      {selected && (
        <EmployeeDetailModal
          key={selected.uid}
          employee={metrics.find((m) => m.uid === selected.uid) ?? selected}
          leads={leads}
          deals={allDeals}
          onClose={() => setSelected(null)}
          onEdit={() => openEdit(selected)}
        />
      )}

      <Modal
        isOpen={!!editing}
        onClose={() => !busy && setEditing(null)}
        title="Edit Employee"
        maxWidth="max-w-md"
      >
        <form onSubmit={submitEdit} className="space-y-4">
          <LabelledInput id="edit-emp-name" label="Full Name" required value={editName} onChange={setEditName} disabled={busy} />
          <LabelledInput id="edit-emp-email" type="email" label="Email Address" required value={editEmail} onChange={setEditEmail} disabled={busy} />
          <LabelledInput
            id="edit-emp-pass"
            type="password"
            label="New Password (Optional)"
            value={editPassword}
            onChange={setEditPassword}
            disabled={busy}
            minLength={8}
            placeholder="Leave blank to keep current"
          />

          <div className="w-full space-y-1.5">
            <label htmlFor="edit-emp-role" className="block text-sm font-semibold text-slate-700">
              Role
            </label>
            <select
              id="edit-emp-role"
              value={editJobTitle}
              onChange={(e) => setEditJobTitle(e.target.value)}
              disabled={busy}
              className="w-full cursor-pointer rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none transition-all focus:border-emerald-700 focus:ring-4 focus:ring-emerald-700/10"
            >
              {JOB_TITLES.map((title) => (
                <option key={title} value={title}>
                  {title}
                </option>
              ))}
            </select>
          </div>

          <div className="w-full space-y-1.5">
            <label htmlFor="edit-emp-priority" className="block text-sm font-semibold text-slate-700">
              Lane Priority (1 = first in line)
            </label>
            <select
              id="edit-emp-priority"
              value={editPriority}
              onChange={(e) => setEditPriority(Number(e.target.value))}
              disabled={busy}
              className="w-full cursor-pointer rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none transition-all focus:border-emerald-700 focus:ring-4 focus:ring-emerald-700/10"
            >
              {Array.from({ length: MAX_PRIORITY }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  Priority {n}
                </option>
              ))}
            </select>
            <p className="text-xs text-slate-500">
              {editing?.autoPriority === false
                ? "Set by hand — automatic recalculation will not move this employee."
                : "Currently automatic. Changing it here pins it until you clear the pin."}
            </p>
          </div>

          {/* Monthly KPI targets — the denominator of every percentage on the
              Day End Report. Changing one changes what "100%" means for this
              employee, and therefore where they rank in the lane. */}
          <div className="w-full space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="text-sm font-semibold text-slate-700">Monthly KPI Targets</div>
            <div className="grid grid-cols-3 gap-2.5">
              {KPI_METRICS.map((metric) => (
                <label key={metric} className="block space-y-1">
                  <span className="block text-[11px] text-slate-500">
                    {KPI_METRIC_LABELS[metric]}
                  </span>
                  <input
                    type="number"
                    min="1"
                    max="100000"
                    value={editTargets[metric]}
                    onChange={(e) =>
                      setEditTargets((prev) => ({
                        ...prev,
                        [metric]: Math.max(1, Number(e.target.value) || 1),
                      }))
                    }
                    disabled={busy}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm font-medium tabular-nums text-slate-900 outline-none transition-all focus:border-emerald-700 focus:ring-4 focus:ring-emerald-700/10"
                  />
                </label>
              ))}
            </div>
            <p className="text-xs text-slate-500">
              Year-to-date targets are these figures multiplied by the months elapsed.
            </p>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-emerald-600 py-3 text-xs font-semibold text-white shadow-md shadow-emerald-600/20 transition-all hover:bg-emerald-700 disabled:opacity-50"
            >
              {busy ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
