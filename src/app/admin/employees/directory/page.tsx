"use client";

import { useState, useMemo, useEffect } from "react";
import { createPortal } from "react-dom";
import { useAuth } from "@/context/AuthContext";
import { useProtectedRoute } from "@/hooks/useProtectedRoute";
import { useEmployees } from "@/hooks/useEmployees";
import { useLeads } from "@/hooks/useLeads";
import { useFinancials } from "@/hooks/useFinancials";
import { buildEmployeeMetrics } from "@/lib/metrics";
import { Search, Plus } from "lucide-react";
import { Banner, FullPageSpinner, ResponsiveTableWrapper, TableRow, TableCell, LabelledInput } from "@/components/admin/AdminShared";
import { Modal } from "@/components/ui/Modal";
import { EmployeeStatusBadge } from "@/components/ui/AdminTable";
import { createEmployee, updateEmployee } from "@/lib/clientActions";
import { formatMoney } from "@/lib/money";
import { X, Edit2 } from "lucide-react";
import type { Lead } from "@/hooks/useLeads";
import type { DealRecord } from "@/hooks/useFinancials";
import type { EmployeeMetrics } from "@/lib/metrics";

export default function EmployeeDirectoryPage() {
  const { role, loading: authLoading, getIdToken } = useAuth();
  useProtectedRoute(["admin"]);
  const isAdmin = role === "admin";
  const { employees, loading: empLoading, error: empError } = useEmployees(isAdmin);
  const { leads, loading: leadsLoading } = useLeads(isAdmin ? "admin" : null);
  const { allDeals } = useFinancials({ key: "ALL", from: null, to: null, label: "ALL" }, isAdmin);

  const [searchQuery, setSearchQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ tone: "error" | "success"; text: string } | null>(null);

  const [selectedEmployee, setSelectedEmployee] = useState<EmployeeMetrics | null>(null);
  const [editingEmployee, setEditingEmployee] = useState<EmployeeMetrics | null>(null);

  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editPassword, setEditPassword] = useState("");
  const [editPriority, setEditPriority] = useState<number>(10);

  const metrics = useMemo(() => buildEmployeeMetrics(employees, leads, allDeals), [employees, leads, allDeals]);

  const filteredMetrics = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return metrics.filter((emp) => {
      if (q && !emp.name.toLowerCase().includes(q) && !emp.email.toLowerCase().includes(q)) return false;
      return true;
    }).sort((a, b) => a.name.localeCompare(b.name));
  }, [metrics, searchQuery]);

  if (authLoading || empLoading || leadsLoading) return <FullPageSpinner />;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const token = await getIdToken();
      const res = await createEmployee(token, { name, email, password, priority: 10 });
      if (res.ok) {
        setBanner({ tone: "success", text: "Employee created." });
        setIsOpen(false);
        setName(""); setEmail(""); setPassword("");
      } else {
        setBanner({ tone: "error", text: res.error || "Failed to create." });
      }
    } catch {
      setBanner({ tone: "error", text: "Network error." });
    } finally {
      setBusy(false);
    }
  };

  const openEdit = (emp: EmployeeMetrics) => {
    setEditingEmployee(emp);
    setEditName(emp.name);
    setEditEmail(emp.email);
    setEditPassword("");
    setEditPriority(emp.priority);
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEmployee) return;
    setBusy(true);
    try {
      const token = await getIdToken();
      const res = await updateEmployee(token, editingEmployee.uid, {
        name: editName !== editingEmployee.name ? editName : undefined,
        email: editEmail !== editingEmployee.email ? editEmail : undefined,
        password: editPassword || undefined,
        priority: editPriority !== editingEmployee.priority ? editPriority : undefined,
      });
      if (res.ok) {
        setBanner({ tone: "success", text: "Employee updated." });
        setEditingEmployee(null);
        if (selectedEmployee?.uid === editingEmployee.uid) {
          setSelectedEmployee({ ...selectedEmployee, name: editName, email: editEmail, priority: editPriority });
        }
      } else {
        setBanner({ tone: "error", text: res.error || "Failed to update." });
      }
    } catch {
      setBanner({ tone: "error", text: "Network error." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-800 tracking-tight">Employee Directory</h1>
          <p className="text-xs text-slate-500 mt-0.5">View team members and their lifetime performance.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsOpen(true)}
            className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl px-4 py-2 text-xs font-semibold shadow-sm transition-colors whitespace-nowrap flex items-center gap-1.5"
          >
            <Plus size={14} /> New Employee
          </button>
        </div>
      </div>

      {/* Search Toolbar */}
      <div className="flex flex-col lg:flex-row gap-3 bg-white p-4 rounded-2xl border border-slate-100 shadow-[0_2px_15px_rgba(0,0,0,0.03)]">
        <div className="relative flex-1 lg:max-w-xs flex items-center">
          <Search className="pointer-events-none absolute left-3 text-slate-400" size={15} />
          <input
            type="text"
            placeholder="Search employees..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-50/50 border border-slate-200/80 rounded-xl pl-9 pr-4 py-2.5 text-xs text-slate-800 focus:ring-2 focus:ring-emerald-500/10 focus:border-emerald-500 outline-none transition-all placeholder:text-slate-400"
          />
        </div>
      </div>

      {(banner || empError) && (
        <div className="space-y-2">
          {empError && <Banner tone="error" text={empError} />}
          {banner && <Banner tone={banner.tone} text={banner.text} onDismiss={() => setBanner(null)} />}
        </div>
      )}

      <ResponsiveTableWrapper minWidth={800}>
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <th className="px-5 py-3.5">Employee</th>
              <th className="px-5 py-3.5">Status</th>
              <th className="px-5 py-3.5 text-right">Handled</th>
              <th className="px-5 py-3.5 text-right">Won / Lost</th>
              <th className="px-5 py-3.5 text-right">Profit Generated</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredMetrics.map((emp) => (
              <TableRow key={emp.uid} onClick={() => setSelectedEmployee(emp)}>
                <TableCell>
                  <div className="font-semibold text-slate-900">{emp.name}</div>
                  <div className="text-xs text-slate-400 font-normal mt-0.5">{emp.email}</div>
                </TableCell>
                <TableCell>
                  <EmployeeStatusBadge status={emp.status} />
                </TableCell>
                <TableCell numeric>{emp.assigned}</TableCell>
                <TableCell numeric>
                  <span className="text-emerald-600 font-semibold">{emp.closedWon}</span> / <span className="text-rose-600 font-semibold">{emp.lost}</span>
                </TableCell>
                <TableCell numeric tone={emp.profit >= 0 ? "positive" : "negative"}>
                  {formatMoney(emp.profit)}
                </TableCell>
              </TableRow>
            ))}
            {filteredMetrics.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-400">
                  No employees match your search.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </ResponsiveTableWrapper>

      <Modal isOpen={isOpen} onClose={() => !busy && setIsOpen(false)} title="Add Employee" maxWidth="max-w-md">
        <form onSubmit={handleCreate} className="space-y-4">
          <LabelledInput id="emp-name" label="Full Name" required value={name} onChange={setName} disabled={busy} placeholder="e.g. Ayesha Khan" />
          <LabelledInput id="emp-email" type="email" label="Email Address" required value={email} onChange={setEmail} disabled={busy} placeholder="ayesha@crm.com" />
          <LabelledInput id="emp-pass" type="password" label="Temporary Password" required value={password} onChange={setPassword} disabled={busy} minLength={8} placeholder="Min. 8 characters" />
          <div className="pt-2">
            <button type="submit" disabled={busy} className="w-full bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl py-3 text-xs font-semibold shadow-md shadow-emerald-600/20 transition-all disabled:opacity-50">
              {busy ? "Creating..." : "Create Account"}
            </button>
          </div>
        </form>
      </Modal>

      {selectedEmployee && (
        <EmployeePerformanceModal
          employee={selectedEmployee}
          leads={leads}
          deals={allDeals}
          onClose={() => setSelectedEmployee(null)}
          onEdit={() => openEdit(selectedEmployee)}
        />
      )}

      <Modal isOpen={!!editingEmployee} onClose={() => !busy && setEditingEmployee(null)} title="Edit Employee" maxWidth="max-w-md">
        <form onSubmit={handleUpdate} className="space-y-4">
          <LabelledInput id="edit-emp-name" label="Full Name" required value={editName} onChange={setEditName} disabled={busy} />
          <LabelledInput id="edit-emp-email" type="email" label="Email Address" required value={editEmail} onChange={setEditEmail} disabled={busy} />
          <LabelledInput id="edit-emp-pass" type="password" label="New Password (Optional)" value={editPassword} onChange={setEditPassword} disabled={busy} minLength={8} placeholder="Leave blank to keep current" />
          <LabelledInput id="edit-emp-priority" type="number" label="Priority (1 = Highest)" required value={String(editPriority)} onChange={(v) => setEditPriority(Number(v))} disabled={busy} />
          <div className="pt-2">
            <button type="submit" disabled={busy} className="w-full bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl py-3 text-xs font-semibold shadow-md shadow-emerald-600/20 transition-all disabled:opacity-50">
              {busy ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

interface EmployeePerformanceModalProps {
  employee: EmployeeMetrics;
  leads: Lead[];
  deals: DealRecord[];
  onClose: () => void;
  onEdit: () => void;
}

function EmployeePerformanceModal({ employee, leads, deals, onClose, onEdit }: EmployeePerformanceModalProps) {
  const ownLeads = leads.filter((l) => l.assignedUserId === employee.uid);
  const ownDeals = deals.filter((d) => d.userId === employee.uid);
  const [activeTab, setActiveTab] = useState<"leads" | "deals">("leads");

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
  const acceptanceRate = employee.assigned > 0 ? ((employee.accepted / employee.assigned) * 100).toFixed(1) : "0.0";

  if (typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-5 md:p-8">
      <div
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm animate-modal-fade"
        onClick={onClose}
        aria-hidden
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Employee: ${employee.name}`}
        className="relative z-10 flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-[28px] border border-slate-200/80 bg-white shadow-[0_24px_70px_-15px_rgba(15,23,42,0.35)] animate-modal-pop"
      >
        {/* Header */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-b border-slate-100 bg-white px-6 py-5 sm:px-8">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-emerald-600 text-white font-bold shadow-md shadow-emerald-500/20 text-base">
              {employee.name ? employee.name.charAt(0).toUpperCase() : "E"}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="truncate text-xl font-bold text-slate-900 tracking-tight">{employee.name}</h2>
                <EmployeeStatusBadge status={employee.status} />
                <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">
                  Priority {employee.priority}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5 truncate">{employee.email}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={onEdit}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <Edit2 size={13} />
              <span>Edit Details</span>
            </button>
            <button
              onClick={onClose}
              aria-label="Close"
              className="flex h-9 w-9 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Metrics Grid */}
        <div className="shrink-0 border-b border-slate-100 bg-slate-50/60 px-6 py-4 sm:px-8">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-3 shadow-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Leads Handled</span>
              <p className="mt-1 text-lg font-bold text-slate-900 tabular-nums">{employee.assigned}</p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-3 shadow-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Acceptance Rate</span>
              <p className="mt-1 text-lg font-bold text-slate-900 tabular-nums">{acceptanceRate}%</p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-3 shadow-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Win Rate</span>
              <p className="mt-1 text-lg font-bold text-slate-900 tabular-nums">{winRate}%</p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-3 shadow-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Missed Leads</span>
              <p className={`mt-1 text-lg font-bold tabular-nums ${employee.missed > 0 ? "text-rose-600 font-extrabold" : "text-slate-900"}`}>
                {employee.missed}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-3 shadow-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Won / Lost</span>
              <p className="mt-1 text-lg font-bold tabular-nums text-slate-900">
                <span className="text-emerald-600">{employee.closedWon}</span> / <span className="text-rose-500">{employee.lost}</span>
              </p>
            </div>
            <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-3 shadow-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">Profit Generated</span>
              <p className={`mt-1 text-lg font-black tabular-nums ${employee.profit >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                {formatMoney(employee.profit)}
              </p>
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex shrink-0 border-b border-slate-100 bg-white px-6 sm:px-8">
          <button
            onClick={() => setActiveTab("leads")}
            className={`flex items-center gap-2 border-b-2 px-4 py-3 text-xs font-bold transition-all ${
              activeTab === "leads"
                ? "border-emerald-600 text-emerald-700"
                : "border-transparent text-slate-400 hover:text-slate-700"
            }`}
          >
            <span>Assigned Leads</span>
            <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
              {ownLeads.length}
            </span>
          </button>
          <button
            onClick={() => setActiveTab("deals")}
            className={`flex items-center gap-2 border-b-2 px-4 py-3 text-xs font-bold transition-all ${
              activeTab === "deals"
                ? "border-emerald-600 text-emerald-700"
                : "border-transparent text-slate-400 hover:text-slate-700"
            }`}
          >
            <span>Deals Closed</span>
            <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
              {ownDeals.length}
            </span>
          </button>
        </div>

        {/* Scrollable Tab Content */}
        <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto bg-slate-50/50 p-6 sm:p-8">
          {activeTab === "leads" ? (
            ownLeads.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center text-xs text-slate-400">
                No leads currently assigned to this employee.
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="px-5 py-3">Lead Name</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3">Source</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {ownLeads.map((l) => (
                      <tr key={l.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="px-5 py-3 font-semibold text-slate-900">
                          <div>{l.name}</div>
                          <div className="text-[11px] font-normal text-slate-400">{l.phone || l.email || "No contact info"}</div>
                        </td>
                        <td className="px-5 py-3">
                          <span className="inline-block rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-bold text-slate-700 capitalize">
                            {l.status.replace(/_/g, " ").toLowerCase()}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-slate-600 font-medium">
                          <div>{l.source === "MANUAL_ENTRY" ? "Manual Intake" : l.source}</div>
                          {l.campaignName && <div className="text-[11px] font-normal text-slate-400">{l.campaignName}</div>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : ownDeals.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center text-xs text-slate-400">
              No closed deals recorded for this employee yet.
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-5 py-3">Customer</th>
                    <th className="px-5 py-3">Package / Service</th>
                    <th className="px-5 py-3 text-right">Revenue</th>
                    <th className="px-5 py-3 text-right">Profit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ownDeals.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="px-5 py-3 font-semibold text-slate-900">
                        <div>{d.customer?.name || "Customer"}</div>
                        <div className="text-[11px] font-normal text-slate-400">{d.customer?.phone || "—"}</div>
                      </td>
                      <td className="px-5 py-3 text-slate-600 font-medium">{d.serviceDescription || "—"}</td>
                      <td className="px-5 py-3 text-right font-medium text-slate-700 tabular-nums">
                        {formatMoney(d.amountReceived)}
                      </td>
                      <td className="px-5 py-3 text-right font-bold text-emerald-600 tabular-nums">
                        {formatMoney(d.profit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

