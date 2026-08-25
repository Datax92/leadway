"use client";

import { useState, useMemo } from "react";
import { useAuth } from "@/context/AuthContext";
import { useProtectedRoute } from "@/hooks/useProtectedRoute";
import { useLeads, type Lead } from "@/hooks/useLeads";
import { useEmployees } from "@/hooks/useEmployees";
import { useCampaigns } from "@/hooks/useCampaigns";
import { SelectPill, SelectOption } from "@/app/admin/SelectPill";
import { LeadSection, Banner, FullPageSpinner, LabelledInput } from "@/components/admin/AdminShared";
import { AssignModal } from "@/components/admin/AssignModal";
import {
  Trash2, Plus, Search, User, Phone, Mail, MapPin,
  Calendar, AlertCircle, Target, UserCheck,
  FileText, Sparkles, PhoneCall,
  UserPlus, Workflow, History, HandCoins, Megaphone
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { DateTimePicker } from "@/components/ui/DateTimePicker";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { createLead } from "@/lib/clientActions";
import { resolveRange, RANGE_LABELS, type RangeKey, withinRange } from "@/lib/dates";
import { LEAD_STATUS_LABELS, type LeadStatus } from "@/lib/leadStatus";

export default function NewLeadsPage() {
  const { role, loading: authLoading, getIdToken } = useAuth();
  useProtectedRoute(["admin"]);
  const isAdmin = role === "admin";
  const { leads, loading: leadsLoading, error: leadsError } = useLeads(isAdmin ? "admin" : null);
  const { employees, error: employeesError } = useEmployees(isAdmin);
  const { campaigns } = useCampaigns(leads, [], "ALL", isAdmin);

  const [searchQuery, setSearchQuery] = useState("");
  const [periodFilter, setPeriodFilter] = useState<RangeKey>("ALL");
  const [assigningLead, setAssigningLead] = useState<Lead | null>(null);
  const [banner, setBanner] = useState<{ tone: "error" | "success"; text: string } | null>(null);

  const [isAddingLead, setIsAddingLead] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newCity, setNewCity] = useState("");
  const [newStatus, setNewStatus] = useState<LeadStatus>("NEW");
  const [newAssignee, setNewAssignee] = useState<string>("");
  const [newCampaignId, setNewCampaignId] = useState<string>("");
  const [newCreatedAt, setNewCreatedAt] = useState<string>("");

  const [followUps, setFollowUps] = useState<Array<{ message: string; callMade: boolean; occurredAt: string }>>([]);

  const [dealDesc, setDealDesc] = useState("");
  const [dealReceived, setDealReceived] = useState("");
  const [dealPayable, setDealPayable] = useState("");
  const [dealMethod, setDealMethod] = useState("Cash");
  const [dealDate, setDealDate] = useState("");
  const [dealNotes, setDealNotes] = useState("");

  const employeeName = (uid: string | null | undefined) => employees.find((e) => e.uid === uid)?.name;

  const statusOptions = useMemo(() => {
    const badges: Record<LeadStatus, { text: string; className: string }> = {
      NEW: { text: "Intake", className: "bg-sky-50 text-sky-700 border border-sky-200" },
      ASSIGNED: { text: "Assigned", className: "bg-indigo-50 text-indigo-700 border border-indigo-200" },
      ACCEPTED: { text: "Accepted", className: "bg-emerald-50 text-emerald-700 border border-emerald-200" },
      CONTACTED: { text: "Engaged", className: "bg-blue-50 text-blue-700 border border-blue-200" },
      FOLLOW_UP: { text: "Pending", className: "bg-violet-50 text-violet-700 border border-violet-200" },
      INTERESTED: { text: "High Intent", className: "bg-amber-50 text-amber-700 border border-amber-200" },
      NEGOTIATION: { text: "In Review", className: "bg-orange-50 text-orange-700 border border-orange-200" },
      CLOSED_WON: { text: "Won", className: "bg-emerald-100 text-emerald-800 border border-emerald-300" },
      CLOSED_LOST: { text: "Lost", className: "bg-rose-50 text-rose-700 border border-rose-200" },
      NOT_INTERESTED: { text: "Declined", className: "bg-slate-100 text-slate-700 border border-slate-200" },
      NO_RESPONSE: { text: "Unreachable", className: "bg-slate-100 text-slate-600 border border-slate-200" },
      UNASSIGNED_NO_CAPACITY: { text: "Manual", className: "bg-rose-50 text-rose-700 border border-rose-200" },
    };

    return (Object.keys(LEAD_STATUS_LABELS) as LeadStatus[]).map((key) => ({
      value: key,
      label: LEAD_STATUS_LABELS[key],
      badge: badges[key],
    }));
  }, []);

  const employeeOptions = useMemo(() => {
    const unassigned = [{ value: "", label: "(Unassigned)", description: "Leave lead in unassigned pool" }];
    const active = employees
      .filter((e) => e.status === "ACTIVE")
      .map((emp) => ({
        value: emp.uid,
        label: emp.name,
        badge: { text: `P${emp.priority}`, className: "bg-slate-100 text-slate-700 border border-slate-200" },
        description: emp.email || undefined,
      }));
    return [...unassigned, ...active];
  }, [employees]);

  const paymentMethodOptions = useMemo(() => {
    return ["Cash", "Bank Transfer", "Cheque", "Easypaisa", "JazzCash", "Card", "Other"].map((m) => ({
      value: m,
      label: m,
    }));
  }, []);

  const campaignOptions = useMemo(() => {
    const direct = [{ value: "", label: "(No Campaign / Direct)", description: "Direct intake or unassigned" }];
    const list = campaigns.map((camp) => ({
      value: camp.id,
      label: camp.name,
      badge: {
        text: camp.status === "ACTIVE" ? "Running" : camp.status === "COMPLETED" ? "Completed" : camp.status,
        className: camp.status === "ACTIVE" ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-slate-100 text-slate-700 border border-slate-200"
      },
      description: `${camp.platform}${camp.category ? ` • ${camp.category}` : ""}`,
    }));
    return [...direct, ...list];
  }, [campaigns]);

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const range = resolveRange(periodFilter);
    return leads.filter((lead) => {
      if (!withinRange(lead.createdAt, range)) return false;
      if (q) {
        const haystack = [lead.name, lead.phone, lead.email, lead.city].filter(Boolean).join(" ").toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [leads, searchQuery, periodFilter]);

  const newLeads = filteredLeads.filter((l) => l.status === "NEW");
  const strandedLeads = filteredLeads.filter((l) => l.status === "UNASSIGNED_NO_CAPACITY");

  const resetForm = () => {
    setNewName("");
    setNewPhone("");
    setNewEmail("");
    setNewCity("");
    setNewStatus("NEW");
    setNewAssignee("");
    setNewCampaignId("");
    setNewCreatedAt("");
    setFollowUps([]);
    setDealDesc("");
    setDealReceived("");
    setDealPayable("");
    setDealMethod("Cash");
    setDealDate("");
    setDealNotes("");
    setFormError(null);
  };

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    // Validation 1: Full Name required (min 2 chars, letters/spaces only)
    if (!newName.trim() || newName.trim().length < 2) {
      setFormError("Full Name is required (minimum 2 characters).");
      return;
    }
    if (!/^[a-zA-Z\s.'-]+$/.test(newName.trim())) {
      setFormError("Full Name should only contain letters, spaces, and basic punctuation.");
      return;
    }

    // Validation 2: Email format (if provided)
    if (newEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail.trim())) {
      setFormError("Please provide a valid email address (e.g. name@example.com).");
      return;
    }

    // Validation 3: Phone format (if provided)
    if (newPhone.trim() && !/^[\d\s+()-]{7,}$/.test(newPhone.trim())) {
      setFormError("Please enter a valid phone number (at least 7 digits).");
      return;
    }

    // Validation 4: Creation date cannot be in the future
    if (newCreatedAt && new Date(newCreatedAt).getTime() > Date.now()) {
      setFormError("Original Creation Date cannot be in the future.");
      return;
    }

    // Validation 5: Closed Won deal details
    if (newStatus === "CLOSED_WON") {
      if (!dealDesc.trim()) {
        setFormError("Service Description is required for Closed Won deals.");
        return;
      }
      if (dealReceived === "" || isNaN(Number(dealReceived)) || Number(dealReceived) < 0) {
        setFormError("Please enter a valid received amount (number >= 0).");
        return;
      }
      if (dealPayable !== "" && (isNaN(Number(dealPayable)) || Number(dealPayable) < 0)) {
        setFormError("Payable amount must be a valid positive number.");
        return;
      }
    }

    // Validation 6: Follow-up notes message
    for (let i = 0; i < followUps.length; i++) {
      if (!followUps[i].message.trim()) {
        setFormError(`Note #${i + 1} message cannot be blank.`);
        return;
      }
      if (!followUps[i].occurredAt) {
        setFormError(`Note #${i + 1} timestamp is required.`);
        return;
      }
    }

    setBusy(true);
    try {
      const token = await getIdToken();
      let dealData = undefined;
      if (newStatus === "CLOSED_WON") {
        dealData = {
          serviceDescription: dealDesc.trim(),
          amountReceived: Number(dealReceived) || 0,
          payableAmount: Number(dealPayable) || 0,
          paymentMethod: dealMethod,
          dealDate: dealDate || new Date().toISOString().slice(0, 10),
          notes: dealNotes.trim() || undefined
        };
      }

      const matchedCampaign = campaigns.find((c) => c.id === newCampaignId);

      const res = await createLead(token, {
        name: newName.trim(),
        phone: newPhone.trim() || undefined,
        email: newEmail.trim() || undefined,
        city: newCity.trim() || undefined,
        status: newStatus,
        assignedUserId: newAssignee || null,
        campaignId: newCampaignId || null,
        campaignName: matchedCampaign?.name || null,
        createdAt: newCreatedAt ? new Date(newCreatedAt).toISOString() : undefined,
        followUps: followUps.length > 0 ? followUps.map(f => ({ ...f, message: f.message.trim() })) : undefined,
        deal: dealData
      });

      if (res.ok) {
        setBanner({ tone: "success", text: "Lead successfully created and imported into pipeline." });
        setIsAddingLead(false);
        resetForm();
      } else {
        setFormError(res.error || "Failed to create lead.");
      }
    } catch {
      setFormError("A network error occurred while creating the lead.");
    } finally {
      setBusy(false);
    }
  };

  if (authLoading || leadsLoading) return <FullPageSpinner />;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-800 tracking-tight">New Leads</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Incoming unassigned inquiries and direct lead intake.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              resetForm();
              setIsAddingLead(true);
            }}
            className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-colors"
          >
            <Plus size={16} />
            <span>Import Lead</span>
          </button>
        </div>
      </div>

      {(banner || leadsError || employeesError) && (
        <div className="space-y-2">
          {leadsError && <Banner tone="error" text={leadsError} />}
          {employeesError && <Banner tone="error" text={employeesError} />}
          {banner && <Banner tone={banner.tone} text={banner.text} onDismiss={() => setBanner(null)} />}
        </div>
      )}

      {/* Filter Toolbar Card */}
      <div className="flex flex-col lg:flex-row gap-3 bg-white p-4 rounded-2xl border border-slate-100 shadow-[0_2px_15px_rgba(0,0,0,0.03)]">
        <div className="relative flex-1 lg:max-w-xs flex items-center">
          <Search className="pointer-events-none absolute left-3 text-slate-400" size={15} />
          <input
            type="text"
            placeholder="Search new leads..."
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
        </div>
      </div>

      <div className="space-y-10">
        {newLeads.length === 0 && strandedLeads.length === 0 && (
          <div className="text-slate-500 p-8 text-center bg-surface border border-slate-200 rounded-2xl">
            No pending leads. All leads have been assigned.
          </div>
        )}

        {strandedLeads.length > 0 && (
          <LeadSection
            title="No active capacity"
            subtitle="Arrived when all active employees were full or busy. Assign manually."
            leads={strandedLeads}
            actionText="Assign"
            onLeadClick={(lead: Lead) => setAssigningLead(lead)}
            employeeName={employeeName}
            tone="critical"
          />
        )}

        {newLeads.length > 0 && (
          <LeadSection
            title="New leads"
            subtitle="Awaiting first assignment."
            leads={newLeads}
            actionText="Assign"
            onLeadClick={(lead: Lead) => setAssigningLead(lead)}
            employeeName={employeeName}
            tone="urgent"
          />
        )}
      </div>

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

      {/* Historical Lead Import — single-page modal */}
      <Modal
        isOpen={isAddingLead}
        onClose={() => !busy && setIsAddingLead(false)}
        title="Historical Lead Import"
        subtitle="Backfill a past lead into the pipeline with its history intact."
        icon={<UserPlus size={18} />}
        maxWidth="max-w-2xl"
        bodyClassName=""
      >
        <form onSubmit={handleCreateLead}>
          <div className="max-h-[70vh] space-y-8 overflow-y-auto px-5 py-5 sm:px-7">
            {formError && (
              <div className="flex items-center gap-2.5 rounded-xl border border-rose-200/80 bg-rose-50 p-3.5 text-xs font-medium text-rose-700">
                <AlertCircle size={16} className="shrink-0 text-rose-500" />
                <span>{formError}</span>
              </div>
            )}

            {/* Section: Client Information */}
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-slate-700">
                <User size={15} className="text-emerald-600" />
                <h3 className="text-sm font-bold">Client</h3>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="import-lead-name" className="block text-xs font-semibold text-slate-700">
                    Full Name <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
                    <input
                      id="import-lead-name"
                      type="text"
                      required
                      minLength={2}
                      value={newName}
                      onChange={(e) => { setNewName(e.target.value); if (formError) setFormError(null); }}
                      disabled={busy}
                      placeholder="e.g. Ali Raza"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-9 pr-3.5 text-sm font-medium text-slate-800 outline-none transition-all placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="import-lead-phone" className="block text-xs font-semibold text-slate-700">
                    Phone Number
                  </label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
                    <input
                      id="import-lead-phone"
                      type="tel"
                      value={newPhone}
                      onChange={(e) => { setNewPhone(e.target.value); if (formError) setFormError(null); }}
                      disabled={busy}
                      placeholder="e.g. 0300 1234567"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-9 pr-3.5 text-sm font-medium text-slate-800 outline-none transition-all placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="import-lead-email" className="block text-xs font-semibold text-slate-700">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
                    <input
                      id="import-lead-email"
                      type="email"
                      value={newEmail}
                      onChange={(e) => { setNewEmail(e.target.value); if (formError) setFormError(null); }}
                      disabled={busy}
                      placeholder="e.g. ali@example.com"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-9 pr-3.5 text-sm font-medium text-slate-800 outline-none transition-all placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="import-lead-city" className="block text-xs font-semibold text-slate-700">
                    City / Location
                  </label>
                  <div className="relative">
                    <MapPin className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
                    <input
                      id="import-lead-city"
                      type="text"
                      value={newCity}
                      onChange={(e) => setNewCity(e.target.value)}
                      disabled={busy}
                      placeholder="e.g. Lahore, Islamabad"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-9 pr-3.5 text-sm font-medium text-slate-800 outline-none transition-all placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="import-lead-created" className="block text-xs font-semibold text-slate-700">
                  Original Creation Date <span className="font-normal text-slate-400">(Leave blank to use current time)</span>
                </label>
                <DateTimePicker
                  id="import-lead-created"
                  value={newCreatedAt}
                  max={new Date().toISOString().slice(0, 16)}
                  onChange={(val) => {
                    setNewCreatedAt(val);
                    if (formError) setFormError(null);
                  }}
                  disabled={busy}
                  placeholder="Leave blank for now, or pick past date & time..."
                />
              </div>
            </div>

            <div className="border-t border-slate-100" />

            {/* Section: Pipeline State & Assignment */}
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-slate-700">
                <Workflow size={15} className="text-emerald-600" />
                <h3 className="text-sm font-bold">Pipeline</h3>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">Lead Status</label>
                  <CustomSelect<LeadStatus>
                    id="import-lead-status"
                    value={newStatus}
                    onChange={(val) => {
                      setNewStatus(val);
                      if (val === "NEW" && newAssignee) {
                        setNewAssignee("");
                      }
                    }}
                    options={statusOptions}
                    disabled={busy}
                    leftIcon={<Target size={15} />}
                  />
                  {newStatus === "CLOSED_WON" && (
                    <p className="flex items-center gap-1.5 pt-0.5 text-[11px] font-medium text-emerald-700">
                      <HandCoins size={12} /> A &ldquo;Deal&rdquo; tab has opened up to capture settlement details.
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">Assign To Team Member</label>
                  <CustomSelect<string>
                    id="import-lead-assignee"
                    value={newAssignee}
                    onChange={(val) => {
                      setNewAssignee(val);
                      if (val) {
                        if (newStatus !== "CLOSED_WON" && newStatus !== "CLOSED_LOST" && newStatus !== "NOT_INTERESTED") {
                          setNewStatus("ASSIGNED");
                        }
                      } else {
                        if (newStatus === "ASSIGNED") {
                          setNewStatus("NEW");
                        }
                      }
                    }}
                    options={employeeOptions}
                    disabled={busy}
                    leftIcon={<UserCheck size={15} />}
                    placeholder="Select team member..."
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700">Associated Marketing Campaign</label>
                  <CustomSelect<string>
                    id="import-lead-campaign"
                    value={newCampaignId}
                    onChange={setNewCampaignId}
                    options={campaignOptions}
                    disabled={busy}
                    leftIcon={<Megaphone size={15} />}
                    placeholder="Select campaign..."
                  />
                </div>
              </div>
            </div>

            <div className="border-t border-slate-100" />

            {/* Section: Historical Follow-ups */}
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-slate-700">
                <History size={15} className="text-emerald-600" />
                <h3 className="text-sm font-bold">History</h3>
                {followUps.length > 0 && (
                  <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                    {followUps.length}
                  </span>
                )}
              </div>

              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-slate-500">Record of prior calls or notes, backdated with the lead.</p>
                  <button
                    type="button"
                    onClick={() => setFollowUps([
                      ...followUps,
                      { message: "", callMade: true, occurredAt: newCreatedAt || new Date().toISOString().slice(0, 16) },
                    ])}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-emerald-200/60 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100"
                    disabled={busy}
                  >
                    <Plus size={13} />
                    <span>Add Note</span>
                  </button>
                </div>

                {followUps.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 py-8 text-center">
                    <History size={20} className="mx-auto mb-2 text-slate-300" />
                    <p className="text-xs text-slate-400">No historical follow-up notes added yet.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {followUps.map((fu, idx) => (
                      <div key={idx} className="group relative space-y-3 rounded-xl border border-slate-200/90 bg-slate-50/80 p-4 transition-all hover:bg-slate-50">
                        <button
                          type="button"
                          onClick={() => setFollowUps(followUps.filter((_, i) => i !== idx))}
                          className="absolute right-3 top-3 rounded-lg p-1 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-500"
                          title="Remove Note"
                        >
                          <Trash2 size={15} />
                        </button>

                        <div className="grid grid-cols-1 gap-3 pr-8 sm:grid-cols-2">
                          <div className="space-y-1">
                            <label className="block text-[11px] font-semibold text-slate-600">Timestamp</label>
                            <DateTimePicker
                              value={fu.occurredAt}
                              onChange={(val) => {
                                const n = [...followUps];
                                n[idx].occurredAt = val;
                                setFollowUps(n);
                              }}
                              disabled={busy}
                              required
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="block text-[11px] font-semibold text-slate-600">Activity Type</label>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  const n = [...followUps];
                                  n[idx].callMade = true;
                                  setFollowUps(n);
                                }}
                                className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all ${fu.callMade
                                  ? "border-emerald-500 bg-emerald-500 text-white shadow-xs"
                                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                                  }`}
                              >
                                <PhoneCall size={13} />
                                <span>Phone Call</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const n = [...followUps];
                                  n[idx].callMade = false;
                                  setFollowUps(n);
                                }}
                                className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all ${!fu.callMade
                                  ? "border-emerald-500 bg-emerald-500 text-white shadow-xs"
                                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                                  }`}
                              >
                                <FileText size={13} />
                                <span>Message Note</span>
                              </button>
                            </div>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label className="block text-[11px] font-semibold text-slate-600">
                            Discussion Notes <span className="text-rose-500">*</span>
                          </label>
                          <textarea
                            required
                            value={fu.message}
                            onChange={(e) => {
                              const n = [...followUps];
                              n[idx].message = e.target.value;
                              setFollowUps(n);
                            }}
                            disabled={busy}
                            rows={2}
                            placeholder="Log client feedback, requirements, or discussion outcomes..."
                            className="w-full rounded-xl border border-slate-200 bg-white p-3 text-xs font-normal text-slate-800 outline-none transition-all placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/10"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Section: Deal Settlement (only when status is Closed Won) */}
            {newStatus === "CLOSED_WON" && (
              <>
                <div className="border-t border-slate-100" />
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-slate-700">
                    <HandCoins size={15} className="text-emerald-600" />
                    <h3 className="text-sm font-bold">Deal</h3>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      Service / Package Description <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={dealDesc}
                      onChange={(e) => setDealDesc(e.target.value)}
                      disabled={busy}
                      placeholder="e.g. 5 Marla Executive Plot Booking"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm font-semibold text-slate-800 outline-none transition-all placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-slate-700">
                        Amount Received (Rs) <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-emerald-700">Rs</span>
                        <input
                          type="number"
                          required
                          min="0"
                          value={dealReceived}
                          onChange={(e) => setDealReceived(e.target.value)}
                          disabled={busy}
                          placeholder="0"
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-9 pr-3.5 text-sm font-bold text-slate-800 outline-none transition-all focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-slate-700">Payable Amount (Rs)</label>
                      <div className="relative">
                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-emerald-700">Rs</span>
                        <input
                          type="number"
                          min="0"
                          value={dealPayable}
                          onChange={(e) => setDealPayable(e.target.value)}
                          disabled={busy}
                          placeholder="0"
                          className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pl-9 pr-3.5 text-sm font-bold text-slate-800 outline-none transition-all focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-slate-700">Payment Method</label>
                      <CustomSelect
                        value={dealMethod}
                        onChange={(val) => setDealMethod(val)}
                        options={paymentMethodOptions}
                        disabled={busy}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-slate-700">Settlement Date</label>
                      <DateTimePicker
                        mode="date"
                        value={dealDate}
                        onChange={(val) => setDealDate(val)}
                        disabled={busy}
                        placeholder="Select settlement date..."
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">Additional Settlement Notes</label>
                    <input
                      type="text"
                      value={dealNotes}
                      onChange={(e) => setDealNotes(e.target.value)}
                      disabled={busy}
                      placeholder="Optional voucher or settlement reference..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm font-medium text-slate-800 outline-none transition-all placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10"
                    />
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Sticky footer */}
          <div className="sticky bottom-0 z-10 flex items-center justify-between gap-3 border-t border-slate-100 bg-white/95 px-5 py-4 backdrop-blur sm:px-7">
            <button
              type="button"
              onClick={() => !busy && setIsAddingLead(false)}
              disabled={busy}
              className="rounded-xl border border-slate-200 px-5 py-2.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-tr from-emerald-600 to-emerald-500 px-6 py-2.5 text-xs font-bold text-white shadow-md shadow-emerald-500/20 transition-all hover:from-emerald-700 hover:to-emerald-600 focus:ring-4 focus:ring-emerald-500/20 disabled:opacity-50"
            >
              {busy ? (
                <>
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  <span>Importing...</span>
                </>
              ) : (
                <>
                  <Sparkles size={14} />
                  <span>Import Lead to Pipeline</span>
                </>
              )}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}