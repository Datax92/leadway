"use client";

/**
 * The right-hand lead detail pane of the leads workspace.
 *
 * Visually this is a rebuild against the approved teal design; behaviourally it
 * is the same machine as `LeadDetailModal` — identical client actions, identical
 * payloads, identical guards. That modal is deliberately left untouched because
 * nine other routes still render it.
 *
 * The pane is a fixed frame: sticky identity header, facts strip and tab bar
 * never move, and only the tab body scrolls. That is what lets a lead with
 * thirty follow-ups fit on one screen without the page growing.
 */

import { useMemo, useState } from "react";
import type { Lead } from "@/hooks/useLeads";
import { useLeadHistory } from "@/hooks/useLeads";
import { useDealForLead } from "@/hooks/useFinancials";
import { addFollowUp, setLeadStatus, setLeadTemperature, closeDeal, acceptLead, PAYMENT_METHODS } from "@/lib/clientActions";
import {
  COLD_FOLLOW_UP_THRESHOLD,
  explainTemperature,
  leadTemperature,
  type LeadTemperature,
} from "@/lib/leadTemperature";
import { TEMPERATURE_TONES, TemperatureIcon } from "./TemperatureChrome";
import { USER_SETTABLE_STATUSES, LEAD_STATUS_LABELS, isTerminal, type LeadStatus } from "@/lib/leadStatus";
import { whatsAppUrl, telUrl, formatPhone } from "@/lib/phone";
import { formatMoney } from "@/lib/money";
import { ACCEPT_WINDOW_MINUTES } from "@/lib/constants/distribution";
import { formatBusinessDate, formatBusinessDateTime, karachiDayKey } from "@/lib/dates";
import { CONNECT_MIN_SECONDS, formatDuration, isConnect } from "@/lib/kpi";
import { DEAL_CATEGORIES, DEFAULT_DEAL_CATEGORY } from "@/lib/constants/deals";
import { initialsOf } from "@/lib/leadDisplay";
import {
  Phone, Mail, MapPin, UserCheck, Clock, X, Plus, MessageCircle,
  PhoneCall, AlertTriangle, CheckCircle2, ArrowLeft, Users,
} from "lucide-react";

type Tab = "FOLLOW_UPS" | "AUDIT_TRAIL" | "DEAL_ENTRY";

type Banner = { tone: "error" | "success"; text: string } | null;

/**
 * Display-only pipeline progression behind the six segment track.
 * Terminal-lost states deliberately have no index — they fill the track in rose
 * instead, so "finished badly" never reads as "made it to the end".
 */
const PIPELINE_ORDER: LeadStatus[] = [
  "ASSIGNED", "CONTACTED", "FOLLOW_UP", "INTERESTED", "NEGOTIATION", "CLOSED_WON",
];

const STAGE_INDEX: Partial<Record<LeadStatus, number>> = {
  ASSIGNED: 0, ACCEPTED: 0,
  CONTACTED: 1,
  FOLLOW_UP: 2, NO_RESPONSE: 2,
  INTERESTED: 3,
  NEGOTIATION: 4,
  CLOSED_WON: 5,
};

const EVENT_LABELS: Record<string, string> = {
  LEAD_INGESTED: "Lead received from Meta",
  MANUALLY_CREATED: "Historical lead created by Admin",
  MANUALLY_ASSIGNED: "Assigned by Admin",
  AUTO_ASSIGNED: "Auto-assigned by rotation",
  MANUALLY_REASSIGNED: "Reassigned by Admin",
  AUTO_REASSIGNED: "Reassigned automatically",
  LEAD_ACCEPTED: "Accepted by Employee",
  FORCE_ACCEPTED: "Force-accepted — end of priority lane",
  EXPIRED: "Acceptance window expired",
  AUTO_ASSIGN_FAILED: "No active employee available",
  STATUS_CHANGED: "Status changed",
  FOLLOW_UP_ADDED: "Follow-up logged",
  DEAL_CLOSED: "Deal recorded & closed",
  TEMPERATURE_CHANGED: "Hot / Cold changed",
};

/** Today in Asia/Karachi, as the yyyy-mm-dd a date input expects. */
function todayInputValue(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" }).format(new Date());
}

const INPUT_CLASS =
  "w-full rounded-md border border-[#dceae8] bg-[#f7fbfa] px-3 py-2.5 text-[13.5px] text-[#2b3a39] outline-none transition-colors placeholder:text-[#9aacaa] focus:border-[#4f9c99] focus:bg-white focus:ring-2 focus:ring-[#4f9c99]/15 disabled:opacity-60";

const FIELD_LABEL_CLASS = "flex flex-col gap-1.5 text-xs text-[#5b6d6b]";

export function LeadDetailPane({
  lead,
  onClose,
  userRole,
  getIdToken,
  assigneeName,
  onReassignRequest,
}: {
  lead: Lead;
  onClose: () => void;
  userRole: "admin" | "employee";
  getIdToken: () => Promise<string>;
  assigneeName?: string;
  onReassignRequest?: () => void;
}) {
  const { followUps, events, error: historyError } = useLeadHistory(lead.id);
  const { deal } = useDealForLead(lead.id);
  const [activeTab, setActiveTab] = useState<Tab>("FOLLOW_UPS");
  const [banner, setBanner] = useState<Banner>(null);

  // No per-lead reset logic lives here: the workspace mounts this component
  // with `key={lead.id}`, so selecting a different lead gives it fresh state.
  const closed = isTerminal(lead.status);
  const canEnterDeal = !closed && lead.status !== "ASSIGNED" && lead.status !== "NEW";
  const waUrl = whatsAppUrl(lead.phone);
  const callUrl = telUrl(lead.phone);

  const stageIndex = STAGE_INDEX[lead.status] ?? -1;
  const lostLead = lead.status === "CLOSED_LOST" || lead.status === "NOT_INTERESTED";

  const tabs: Array<{ key: Tab; label: string; count: number | null }> = [
    { key: "FOLLOW_UPS", label: "Follow-ups", count: followUps.length },
    { key: "AUDIT_TRAIL", label: "Audit Trail", count: events.length },
    { key: "DEAL_ENTRY", label: deal ? "Deal Record" : "Deal Entry", count: null },
  ];

  return (
    // `grid-cols-1` is load-bearing: with only grid-rows set, the implicit
    // single column sizes to max-content, so on a phone the header's buttons
    // pushed the whole pane wider than the viewport and the frame clipped it.
    // minmax(0,1fr) lets every row shrink and its children truncate instead.
    <div className="animate-lead-pane grid h-full min-h-0 grid-cols-1 grid-rows-[auto_auto_auto_auto_1fr] overflow-hidden bg-linear-to-b from-[#f3faf9] to-[#e6f1f0]">
      {/* ---------------------------------------------------------------- */}
      {/* Identity header                                                  */}
      {/* ---------------------------------------------------------------- */}
      <header className="flex min-h-[78px] flex-wrap items-center gap-4 bg-[#4f9c99] px-5 py-4 text-white sm:px-[26px]">
        <button
          onClick={onClose}
          aria-label="Back to lead list"
          className="-ml-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white lg:hidden"
        >
          <ArrowLeft size={18} />
        </button>

        <div className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-xl border-[1.5px] border-white/55 bg-white/20 text-base font-medium">
          {initialsOf(lead.name)}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className="truncate text-xl font-medium tracking-[0.2px] text-white">{lead.name}</h2>
            <span className="rounded-full bg-white/20 px-3 py-[3px] text-[11px] tracking-[0.9px] whitespace-nowrap">
              {(LEAD_STATUS_LABELS[lead.status] ?? lead.status).toUpperCase()}
            </span>
          </div>
          <p className="mt-0.5 truncate text-xs text-white/90">
            Lead ID {lead.id.slice(0, 12)} &nbsp;·&nbsp; Source: {lead.source?.replace(/_/g, " ") || "—"}
            &nbsp;·&nbsp; Campaign: {lead.campaignName || "—"}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          {waUrl && (
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-[13px] text-[#2f7d78] transition-colors hover:bg-[#eafaf8]"
            >
              <MessageCircle size={15} className="shrink-0" />
              <span className="hidden sm:inline">WhatsApp</span>
            </a>
          )}
          {callUrl && (
            <a
              href={callUrl}
              className="inline-flex items-center gap-2 rounded-full border border-white/70 px-4 py-2 text-[13px] text-white transition-colors hover:bg-white/15"
            >
              <Phone size={15} className="shrink-0" />
              <span className="hidden sm:inline">Call</span>
            </a>
          )}
          <button
            onClick={onClose}
            aria-label="Close lead"
            className="hidden h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white lg:flex"
          >
            <X size={18} />
          </button>
        </div>
      </header>

      {/* ---------------------------------------------------------------- */}
      {/* Facts strip                                                      */}
      {/* ---------------------------------------------------------------- */}
      <div className="grid grid-cols-2 gap-px border-b border-[#dceae8] bg-[#dceae8] lg:grid-cols-4">
        <FactCell icon={<Phone size={13} />} label="PHONE">
          {lead.phone ? formatPhone(lead.phone) : <span className="text-[#9aacaa]">Not provided</span>}
        </FactCell>

        <FactCell icon={<Mail size={13} />} label="EMAIL" title={lead.email || undefined}>
          {lead.email || <span className="text-[#9aacaa]">Not provided</span>}
        </FactCell>

        <FactCell icon={<MapPin size={13} />} label="CITY / AREA">
          {lead.city || <span className="text-[#9aacaa]">Not specified</span>}
        </FactCell>

        <FactCell
          icon={<UserCheck size={13} />}
          label="ASSIGNEE"
          action={
            userRole === "admin" && !closed && onReassignRequest ? (
              <button
                onClick={onReassignRequest}
                className="text-[11.5px] text-[#2f7d78] transition-colors hover:underline"
              >
                Reassign
              </button>
            ) : undefined
          }
        >
          {lead.assignedUserId ? (assigneeName ?? "Assigned") : <span className="text-[#c08a2e]">(Unassigned)</span>}
        </FactCell>
      </div>

      {/* ---------------------------------------------------------------- */}
      {/* Pipeline stage bar                                               */}
      {/* ---------------------------------------------------------------- */}
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-b border-[#dceae8] bg-[#eef6f5] px-5 py-2.5 sm:px-[26px]">
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2">
          <div className="flex items-center gap-2">
            <label htmlFor="pipeline-stage" className="text-[12.5px] text-[#5b6d6b]">
              Pipeline Stage:
            </label>
            <StageSelect lead={lead} disabled={closed} getIdToken={getIdToken} onResult={setBanner} />
          </div>

          <div className="flex items-center gap-2" aria-hidden>
            {PIPELINE_ORDER.map((stage, i) => (
              <div
                key={stage}
                title={LEAD_STATUS_LABELS[stage]}
                className={`animate-stage-dot h-1 w-[26px] rounded-sm ${
                  lostLead ? "bg-[#e0a49b]" : i <= stageIndex ? "bg-[#4f9c99]" : "bg-[#d6e7e5]"
                }`}
                style={{ animationDelay: `${i * 45}ms` }}
              />
            ))}
          </div>
          {/* Colour is never the only signal — the stage is also named in the select. */}
          <span className="sr-only">
            Stage {stageIndex + 1} of {PIPELINE_ORDER.length}
          </span>

          <TemperatureControl lead={lead} disabled={closed} getIdToken={getIdToken} onResult={setBanner} />
        </div>

        <div className="flex items-center gap-1.5 text-[12.5px] text-[#5b6d6b]">
          <Clock size={14} className="shrink-0 text-[#7e918f]" />
          <span>Created: {formatBusinessDateTime(lead.createdAt)}</span>
        </div>
      </div>

      {/* ---------------------------------------------------------------- */}
      {/* Notices                                                          */}
      {/* ---------------------------------------------------------------- */}
      <div>
        {lead.status === "ASSIGNED" && (
          <AcceptBanner lead={lead} userRole={userRole} getIdToken={getIdToken} onResult={setBanner} />
        )}

        {lead.intakeWarning && (
          <div className="flex items-center gap-2 border-b border-[#f0d9a8] bg-[#fdf6e7] px-5 py-2.5 text-xs text-[#8a6420] sm:px-[26px]">
            <AlertTriangle size={15} className="shrink-0 text-[#c08a2e]" />
            <span>Contact details could not be retrieved from Meta. Please confirm or update manually.</span>
          </div>
        )}

        {banner && (
          <div
            role="status"
            aria-live="polite"
            className={`flex items-start justify-between gap-3 border-b px-5 py-2.5 text-xs sm:px-[26px] ${
              banner.tone === "error"
                ? "border-[#f0c4bd] bg-[#fdeeeb] text-[#a33a29]"
                : "border-[#bfe0dc] bg-[#eef8f7] text-[#2f7d78]"
            }`}
          >
            <span>{banner.text}</span>
            <button onClick={() => setBanner(null)} className="shrink-0 underline">
              Dismiss
            </button>
          </div>
        )}

        {/* Tab bar */}
        <div className="flex items-center gap-1 overflow-x-auto border-b border-[#dceae8] bg-[#fbfdfd] px-5 sm:px-[26px]">
          {tabs.map((tab) => {
            const active = tab.key === activeTab;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                aria-current={active ? "page" : undefined}
                className={`flex shrink-0 items-center gap-2 border-b-2 px-1 py-3.5 text-sm whitespace-nowrap transition-colors ${
                  active ? "border-[#3f8f8a] text-[#2f7d78]" : "border-transparent text-[#6c7d7b] hover:text-[#2f7d78]"
                } mr-6 last:mr-0`}
              >
                <span>{tab.label}</span>
                {tab.count !== null && tab.count > 0 && (
                  <span
                    className={`min-w-[22px] rounded-full px-[7px] py-px text-center text-[11.5px] ${
                      active ? "bg-[#dcecea] text-[#2f7d78]" : "bg-[#eef5f4] text-[#7e918f]"
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
                {tab.key === "DEAL_ENTRY" && deal && (
                  <span className="rounded-full bg-[#dcecea] px-2 py-px text-[11px] text-[#2f7d78]">Closed</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ---------------------------------------------------------------- */}
      {/* Tab body — the only scrolling region                             */}
      {/* ---------------------------------------------------------------- */}
      <div className="teal-scrollbar min-h-0 overflow-y-auto px-5 pt-[22px] pb-[30px] sm:px-[26px]">
        {historyError && (
          <p className="mb-4 rounded-lg border border-[#f0c4bd] bg-[#fdeeeb] p-3.5 text-xs text-[#a33a29]">
            {historyError}
          </p>
        )}

        <div key={activeTab} className="animate-lead-tab">
          {activeTab === "FOLLOW_UPS" && (
            <FollowUpsPanel lead={lead} followUps={followUps} getIdToken={getIdToken} onResult={setBanner} />
          )}

          {activeTab === "AUDIT_TRAIL" && <AuditPanel events={events} />}

          {activeTab === "DEAL_ENTRY" &&
            (deal ? (
              <DealRecord deal={deal} />
            ) : canEnterDeal ? (
              <DealEntryForm
                lead={lead}
                getIdToken={getIdToken}
                onResult={setBanner}
                onDone={() => setActiveTab("FOLLOW_UPS")}
              />
            ) : (
              <div className="rounded-lg border border-dashed border-[#cfe2e0] bg-white/70 p-8 text-center text-[13px] text-[#7e918f]">
                {closed
                  ? "This lead is closed and has no deal entry."
                  : "Accept this lead and advance its stage before entering a deal."}
              </div>
            ))}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Facts strip cell                                                           */
/* -------------------------------------------------------------------------- */

function FactCell({
  icon,
  label,
  children,
  action,
  title,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
  action?: React.ReactNode;
  title?: string;
}) {
  return (
    <div className="min-w-0 bg-[#fbfdfd] px-5 py-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] tracking-[0.6px] text-[#7e918f]">
          <span className="shrink-0 text-[#4f9c99]">{icon}</span>
          <span>{label}</span>
        </div>
        {action}
      </div>
      <p className="mt-1 truncate text-sm text-[#2b3a39]" title={title}>
        {children}
      </p>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Stage select + acceptance                                                  */
/* -------------------------------------------------------------------------- */

function StageSelect({
  lead,
  disabled,
  getIdToken,
  onResult,
}: {
  lead: Lead;
  disabled: boolean;
  getIdToken: () => Promise<string>;
  onResult: (b: Banner) => void;
}) {
  const [busy, setBusy] = useState(false);

  const handleChange = async (next: string) => {
    if (!next || next === lead.status) return;
    setBusy(true);
    onResult(null);
    try {
      const result = await setLeadStatus(await getIdToken(), lead.id, next as LeadStatus);
      if (!result.ok) onResult({ tone: "error", text: result.error });
    } catch {
      onResult({ tone: "error", text: "Could not reach the server. Check your connection." });
    } finally {
      setBusy(false);
    }
  };

  // The lead's own status may be a system state (NEW / ACCEPTED) that users
  // cannot set. It still has to appear, or the select would render blank.
  const options = useMemo(() => {
    const list = [...USER_SETTABLE_STATUSES];
    if (!list.includes(lead.status)) list.unshift(lead.status);
    return list;
  }, [lead.status]);

  return (
    <select
      id="pipeline-stage"
      value={lead.status}
      disabled={disabled || busy}
      onChange={(e) => handleChange(e.target.value)}
      className="cursor-pointer rounded-md border border-[#cfe2e0] bg-white px-3 py-1.5 text-[13px] text-[#2b3a39] outline-none transition-colors focus:border-[#4f9c99] focus:ring-2 focus:ring-[#4f9c99]/15 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {options.map((status) => (
        <option key={status} value={status}>
          {LEAD_STATUS_LABELS[status] ?? status}
        </option>
      ))}
    </select>
  );
}

/**
 * Hot / Cold / Auto.
 *
 * Three states, not two toggles, because "neither" is a real answer: most
 * leads are simply being worked. Auto is the resting position — it hands the
 * lead back to the rule (`lib/leadTemperature`), and it is shown as selected
 * whenever nobody has pinned anything, so the control always reflects where
 * the current reading came from.
 *
 * The button that is already active is still clickable and clears back to
 * Auto, so a mis-click is one click to undo.
 */
function TemperatureControl({
  lead,
  disabled,
  getIdToken,
  onResult,
}: {
  lead: Lead;
  disabled: boolean;
  getIdToken: () => Promise<string>;
  onResult: (b: Banner) => void;
}) {
  const [busy, setBusy] = useState(false);
  const { value, manual } = leadTemperature(lead);

  // Closed leads carry no temperature at all, so the control would only offer
  // a write the server is going to reject.
  if (disabled) return null;

  const apply = async (next: LeadTemperature | null) => {
    setBusy(true);
    onResult(null);
    try {
      const result = await setLeadTemperature(await getIdToken(), lead.id, next);
      if (!result.ok) onResult({ tone: "error", text: result.error });
    } catch {
      onResult({ tone: "error", text: "Could not reach the server. Check your connection." });
    } finally {
      setBusy(false);
    }
  };

  const options: Array<{ key: LeadTemperature | null; label: string }> = [
    { key: "HOT", label: "Hot" },
    { key: "COLD", label: "Cold" },
    { key: null, label: "Auto" },
  ];

  return (
    <div
      className="flex items-center gap-2"
      role="group"
      aria-label="Lead temperature"
      title={explainTemperature(lead)}
    >
      <span className="text-[12.5px] text-[#5b6d6b]">Temperature:</span>
      <div className="flex items-center gap-1 rounded-full border border-[#cfe2e0] bg-white p-[3px]">
        {options.map((option) => {
          const selected = option.key === null ? !manual : manual && value === option.key;
          const tone = option.key ? TEMPERATURE_TONES[option.key] : null;
          return (
            <button
              key={option.label}
              type="button"
              disabled={busy}
              aria-pressed={selected}
              onClick={() => apply(selected && option.key !== null ? null : option.key)}
              style={
                selected && tone
                  ? { background: tone.solid, color: tone.onSolid }
                  : selected
                    ? { background: "#e4f0ef", color: "#2f7d78" }
                    : tone
                      ? { color: tone.softText }
                      : { color: "#7e918f" }
              }
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-medium transition-colors disabled:opacity-50"
            >
              {option.key && <TemperatureIcon temperature={option.key} size={11} />}
              {option.label}
            </button>
          );
        })}
      </div>
      {/* The rule, spelled out. "No progress" rather than "no reply": the app
          cannot see whether a client answered, only whether the rep moved the
          stage. Hidden on narrow panes where the tooltip and the
          screen-reader text still carry it. */}
      <span className="hidden text-[11.5px] text-[#9aacaa] xl:inline">
        {value === null && !manual
          ? `Cold after ${COLD_FOLLOW_UP_THRESHOLD} follow-ups with no progress`
          : explainTemperature(lead)}
      </span>
      <span className="sr-only">{explainTemperature(lead)}</span>
    </div>
  );
}

function AcceptBanner({
  lead,
  userRole,
  getIdToken,
  onResult,
}: {
  lead: Lead;
  userRole: "admin" | "employee";
  getIdToken: () => Promise<string>;
  onResult: (b: Banner) => void;
}) {
  const [busy, setBusy] = useState(false);

  const handleAccept = async () => {
    setBusy(true);
    onResult(null);
    try {
      const result = await acceptLead(await getIdToken(), lead.id);
      onResult(
        result.ok
          ? { tone: "success", text: "Lead accepted. You can now log follow-ups." }
          : { tone: "error", text: result.error }
      );
    } catch {
      onResult({ tone: "error", text: "Could not reach the server. Check your connection." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#cfe2e0] bg-[#e8f5f3] px-5 py-3 sm:px-[26px]">
      <div>
        <h3 className="text-[13px] font-medium text-[#2f7d78]">
          {userRole === "admin" ? "Awaiting Employee Acceptance" : "New Lead Assigned To You"}
        </h3>
        <p className="mt-0.5 text-[11.5px] text-[#5b6d6b]">
          {userRole === "admin"
            ? `Assigned employee has ${ACCEPT_WINDOW_MINUTES} minutes to accept. You can force-accept for them here.`
            : `Please accept this lead within ${ACCEPT_WINDOW_MINUTES} minutes to prevent auto-reassignment.`}
        </p>
      </div>
      <button
        onClick={handleAccept}
        disabled={busy}
        className="rounded-full bg-[#3f8f8a] px-4 py-2 text-[13px] text-white transition-colors hover:bg-[#2f7d78] disabled:opacity-50"
      >
        {busy ? "Accepting…" : userRole === "admin" ? "Force Accept" : "Accept Lead"}
      </button>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Follow-ups                                                                 */
/* -------------------------------------------------------------------------- */

function FollowUpsPanel({
  lead,
  followUps,
  getIdToken,
  onResult,
}: {
  lead: Lead;
  followUps: ReturnType<typeof useLeadHistory>["followUps"];
  getIdToken: () => Promise<string>;
  onResult: (b: Banner) => void;
}) {
  const [showForm, setShowForm] = useState(false);
  const [message, setMessage] = useState("");
  const [callMade, setCallMade] = useState(false);
  const [callCount, setCallCount] = useState("1");
  const [callMinutes, setCallMinutes] = useState("");
  const [callSeconds, setCallSeconds] = useState("");
  const [meetingHeld, setMeetingHeld] = useState(false);
  const [whatsappNote, setWhatsappNote] = useState("");
  const [busy, setBusy] = useState(false);
  const closed = isTerminal(lead.status);

  const durationSeconds =
    (Number(callMinutes) || 0) * 60 + (Number(callSeconds) || 0);
  const willCount = callMade && isConnect(durationSeconds);

  // The employee already logged this lead today, so the server would reject a
  // second one. Say so before they type the note rather than after.
  const loggedToday = followUps.some(
    (fu) => fu.dayKey === karachiDayKey(new Date())
  );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;

    setBusy(true);
    onResult(null);
    try {
      const result = await addFollowUp(await getIdToken(), lead.id, {
        message: message.trim(),
        callMade,
        callCount: Number(callCount) || 1,
        durationSeconds,
        meetingHeld,
        whatsappNote: whatsappNote.trim(),
      });

      if (result.ok) {
        setMessage("");
        setCallMade(false);
        setCallCount("1");
        setCallMinutes("");
        setCallSeconds("");
        setMeetingHeld(false);
        setWhatsappNote("");
        setShowForm(false);
        onResult({
          tone: "success",
          text: result.data?.connect
            ? "Follow-up logged. Counted as a connect."
            : callMade
              ? `Follow-up logged. Under ${formatDuration(CONNECT_MIN_SECONDS)}, so it does not count as a connect.`
              : "Follow-up logged successfully.",
        });
      } else {
        onResult({ tone: "error", text: result.error });
      }
    } catch {
      onResult({ tone: "error", text: "Could not reach the server. Check your connection." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h3 className="text-[19px] font-medium text-[#2b3a39]">Communication History</h3>
          <p className="mt-0.5 text-[12.5px] text-[#7e918f]">
            Immutable log of all interactions, calls, and discussions.
          </p>
        </div>
        {!showForm && !closed && (
          <button
            onClick={() => setShowForm(true)}
            disabled={loggedToday}
            title={loggedToday ? "One follow-up per lead per day. Add the next one tomorrow." : undefined}
            className="inline-flex shrink-0 items-center gap-2 rounded-full bg-[#3f8f8a] px-4 py-2 text-[13px] text-white transition-colors hover:bg-[#2f7d78] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Plus size={14} />
            <span>{loggedToday ? "Logged Today" : "Add Note"}</span>
          </button>
        )}
      </div>

      {showForm && (
        <form onSubmit={submit} className="mb-4 space-y-3.5 rounded-lg border border-[#e0eeec] bg-white p-4">
          <div className="flex items-center justify-between border-b border-[#f0f6f5] pb-2.5">
            <span className="text-[13.5px] text-[#2b3a39]">Log New Discussion</span>
            <span className="flex items-center gap-1.5 text-[11.5px] text-[#9aacaa]">
              <Clock size={12} className="text-[#4f9c99]" />
              {formatBusinessDateTime(new Date())}
            </span>
          </div>

          <label className={FIELD_LABEL_CLASS}>
            <span>
              Discussion Summary <span className="text-[#e05a4a]">*</span>
            </span>
            <textarea
              required
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Record client feedback, requirement specifics, or next action items…"
              className={`${INPUT_CLASS} resize-y`}
            />
          </label>

          <div className="rounded-md border border-[#dceae8] bg-[#f7fbfa] px-3 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-[#5b6d6b]">
                <input
                  type="checkbox"
                  checked={callMade}
                  onChange={(e) => setCallMade(e.target.checked)}
                  className="h-4 w-4 accent-[#3f8f8a]"
                />
                <span>Phone Call Made</span>
              </label>

              <label className="flex cursor-pointer items-center gap-2 text-xs text-[#5b6d6b]">
                <input
                  type="checkbox"
                  checked={meetingHeld}
                  onChange={(e) => setMeetingHeld(e.target.checked)}
                  className="h-4 w-4 accent-[#3f8f8a]"
                />
                <span>Meeting Held</span>
              </label>

              {callMade && (
                <div className="flex items-center gap-1.5 text-xs text-[#5b6d6b]">
                  <span>Count:</span>
                  <input
                    type="number"
                    min="1"
                    max="50"
                    value={callCount}
                    onChange={(e) => setCallCount(e.target.value)}
                    aria-label="Number of calls made"
                    className="w-14 rounded border border-[#dceae8] bg-white py-1 text-center text-xs text-[#2b3a39]"
                  />
                </div>
              )}
            </div>

            {callMade && (
              <div className="mt-3 border-t border-[#e4f0ee] pt-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <span className="text-xs text-[#5b6d6b]">
                    Call duration <span className="text-[#e05a4a]">*</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min="0"
                      max="240"
                      value={callMinutes}
                      onChange={(e) => setCallMinutes(e.target.value)}
                      placeholder="0"
                      aria-label="Call duration minutes"
                      className="w-16 rounded border border-[#dceae8] bg-white py-1 text-center text-xs text-[#2b3a39]"
                    />
                    <span className="text-xs text-[#9aacaa]">min</span>
                    <input
                      type="number"
                      min="0"
                      max="59"
                      value={callSeconds}
                      onChange={(e) => setCallSeconds(e.target.value)}
                      placeholder="00"
                      aria-label="Call duration seconds"
                      className="w-16 rounded border border-[#dceae8] bg-white py-1 text-center text-xs text-[#2b3a39]"
                    />
                    <span className="text-xs text-[#9aacaa]">sec</span>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] ${
                      willCount ? "bg-[#e8f5f3] text-[#2f7d78]" : "bg-[#f4f0ea] text-[#94836a]"
                    }`}
                  >
                    <PhoneCall size={11} />
                    {willCount ? "Counts as a connect" : "Not a connect"}
                  </span>
                </div>
                <p className="mt-2 text-[11.5px] text-[#9aacaa]">
                  A call counts towards your Connects KPI only at{" "}
                  {formatDuration(CONNECT_MIN_SECONDS)} or longer.
                </p>
              </div>
            )}

            <input
              type="text"
              value={whatsappNote}
              onChange={(e) => setWhatsappNote(e.target.value)}
              placeholder="Optional WhatsApp reference note…"
              aria-label="WhatsApp reference note"
              className={`${INPUT_CLASS} mt-3`}
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-full border border-[#cfe2e0] bg-white px-5 py-2 text-[13px] text-[#5b6d6b] transition-colors hover:bg-[#f3faf9]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || !message.trim() || (callMade && durationSeconds === 0)}
              className="rounded-full bg-[#3f8f8a] px-5 py-2 text-[13px] text-white transition-colors hover:bg-[#2f7d78] disabled:opacity-50"
            >
              {busy ? "Saving…" : "Save Follow-up"}
            </button>
          </div>
        </form>
      )}

      {followUps.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#cfe2e0] bg-white/70 p-10 text-center">
          <MessageCircle className="mx-auto mb-2 text-[#a9cfcc]" size={28} />
          <p className="text-[13.5px] text-[#2b3a39]">No follow-ups logged yet</p>
          <p className="mt-0.5 text-[11.5px] text-[#9aacaa]">
            Log every phone call and meeting note to keep the history audit intact.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {followUps.map((fu, index) => (
            <article key={fu.id} className="rounded-lg border border-[#e0eeec] bg-white px-4 py-3.5">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-[#f0f6f5] pb-2.5">
                <div className="text-[13.5px] text-[#2b3a39]">
                  Touch #{followUps.length - index}
                  <span className="text-[#7e918f]"> · {fu.authorEmail ?? "Team Member"}</span>
                </div>
                <div className="text-xs text-[#9aacaa]">
                  {formatBusinessDateTime(fu.occurredAt ?? fu.createdAt)}
                </div>
              </div>

              <p className="mt-2.5 text-[13.5px] leading-relaxed whitespace-pre-wrap text-[#3c4d4b]">{fu.message}</p>

              {(fu.callMade || fu.meetingHeld || fu.whatsappNote) && (
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  {fu.callMade && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e8f5f3] px-3 py-1 text-[11.5px] text-[#2f7d78]">
                      <PhoneCall size={12} />
                      <span>
                        Phone Call{fu.callCount && fu.callCount > 1 ? ` (${fu.callCount}×)` : ""}
                        {fu.durationSeconds ? ` · ${formatDuration(fu.durationSeconds)}` : ""}
                      </span>
                    </span>
                  )}
                  {fu.connect && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#3f8f8a] px-3 py-1 text-[11.5px] text-white">
                      <span>Connect</span>
                    </span>
                  )}
                  {fu.meetingHeld && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e8f5f3] px-3 py-1 text-[11.5px] text-[#2f7d78]">
                      <Users size={12} />
                      <span>Meeting</span>
                    </span>
                  )}
                  {fu.whatsappNote && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e8f5f3] px-3 py-1 text-[11.5px] text-[#2f7d78]">
                      <MessageCircle size={12} />
                      <span>{fu.whatsappNote}</span>
                    </span>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Audit trail                                                                */
/* -------------------------------------------------------------------------- */

function AuditPanel({ events }: { events: ReturnType<typeof useLeadHistory>["events"] }) {
  return (
    <div>
      <h3 className="text-[19px] font-medium text-[#2b3a39]">Audit Trail</h3>
      <p className="mt-0.5 mb-4 text-[12.5px] text-[#7e918f]">
        Every system and user action on this lead, in order.
      </p>

      {events.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#cfe2e0] bg-white/70 p-10 text-center text-[13px] text-[#9aacaa]">
          No audit events recorded yet.
        </div>
      ) : (
        <ol className="flex flex-col">
          {events.map((event, i) => (
            <li key={event.id} className="grid grid-cols-[20px_1fr_auto] items-start gap-4 pb-4.5">
              <div className="flex flex-col items-center gap-1 pt-1">
                <span className="h-[9px] w-[9px] shrink-0 rounded-full bg-[#4f9c99]" />
                {i < events.length - 1 && <span className="min-h-[26px] w-px flex-1 bg-[#d6e7e5]" />}
              </div>

              <div className="min-w-0">
                <p className="text-[13.5px] text-[#2b3a39]">{EVENT_LABELS[event.type] ?? event.type}</p>
                <p className="mt-0.5 text-xs text-[#7e918f]">
                  {event.actorUid?.startsWith("system") ? "System automation" : `User ${event.actorUid.slice(0, 6)}`}
                </p>
                {event.meta && Object.keys(event.meta).length > 0 && (
                  <dl className="mt-1.5 rounded-md border border-[#e0eeec] bg-[#f7fbfa] px-2.5 py-2 text-[11.5px] text-[#5b6d6b]">
                    {Object.entries(event.meta).map(([key, value]) => (
                      <div key={key} className="truncate">
                        <dt className="inline text-[#9aacaa]">{key}:</dt>{" "}
                        <dd className="inline">{String(value ?? "—")}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>

              <span className="shrink-0 text-xs whitespace-nowrap text-[#9aacaa]">
                {formatBusinessDateTime(event.at)}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Deal entry / record                                                        */
/* -------------------------------------------------------------------------- */

function DealEntryForm({
  lead,
  getIdToken,
  onResult,
  onDone,
}: {
  lead: Lead;
  getIdToken: () => Promise<string>;
  onResult: (b: Banner) => void;
  onDone: () => void;
}) {
  const [name, setName] = useState(lead.name ?? "");
  const [phone, setPhone] = useState(lead.phone ?? "");
  const [email, setEmail] = useState(lead.email ?? "");
  const [cnic, setCnic] = useState("");
  const [city] = useState(lead.city ?? "");
  const [serviceDescription, setServiceDescription] = useState("");
  const [amountReceived, setAmountReceived] = useState("");
  const [payableAmount, setPayableAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<string>(PAYMENT_METHODS[0] ?? "Cash");
  const [dealCategory, setDealCategory] = useState<string>(DEFAULT_DEAL_CATEGORY);
  const [dealDate, setDealDate] = useState(todayInputValue());
  const [busy, setBusy] = useState(false);

  const received = Number(amountReceived);
  const payable = Number(payableAmount);
  const profit =
    Number.isFinite(received) && Number.isFinite(payable) && amountReceived !== "" && payableAmount !== ""
      ? received - payable
      : null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    onResult(null);
    try {
      const result = await closeDeal(await getIdToken(), lead.id, {
        customer: { name, phone, email, cnic, address: "", city },
        serviceDescription,
        amountReceived: Number(amountReceived),
        payableAmount: Number(payableAmount),
        paymentMethod,
        dealCategory,
        dealDate,
        notes: "",
      });

      if (result.ok) {
        onResult({ tone: "success", text: `Deal closed successfully. Profit: ${formatMoney(result.data.profit)}.` });
        onDone();
      } else {
        onResult({ tone: "error", text: result.error });
      }
    } catch {
      onResult({ tone: "error", text: "Could not reach the server. Check your connection." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="max-w-[840px]">
      <div className="overflow-hidden rounded-xl border border-[#e0eeec] bg-white">
        <div className="border-b border-[#f0f6f5] px-6 py-5">
          <h3 className="text-lg font-medium text-[#2b3a39]">Record Won Deal</h3>
          <p className="mt-0.5 text-[12.5px] text-[#7e918f]">
            Confirm settlement figures. Closing this lead records revenue permanently.
          </p>
        </div>

        <fieldset className="border-b border-[#f0f6f5] px-6 py-5">
          <legend className="mb-3.5 text-[11.5px] tracking-[1.1px] text-[#4f9c99]">CUSTOMER DETAILS</legend>
          <div className="grid gap-x-4.5 gap-y-3.5 sm:grid-cols-2">
            <label className={FIELD_LABEL_CLASS}>
              <span>
                Full Name <span className="text-[#e05a4a]">*</span>
              </span>
              <input required value={name} onChange={(e) => setName(e.target.value)} className={INPUT_CLASS} />
            </label>
            <label className={FIELD_LABEL_CLASS}>
              <span>
                Phone Number <span className="text-[#e05a4a]">*</span>
              </span>
              <input
                required
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className={INPUT_CLASS}
              />
            </label>
            <label className={FIELD_LABEL_CLASS}>
              <span>Email Address</span>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={INPUT_CLASS} />
            </label>
            <label className={FIELD_LABEL_CLASS}>
              <span>CNIC / ID</span>
              <input
                value={cnic}
                onChange={(e) => setCnic(e.target.value)}
                placeholder="e.g. 35201-1234567-1"
                className={INPUT_CLASS}
              />
            </label>
          </div>
        </fieldset>

        <fieldset className="border-b border-[#f0f6f5] px-6 py-5">
          <legend className="mb-3.5 text-[11.5px] tracking-[1.1px] text-[#4f9c99]">PACKAGE / SERVICE</legend>
          <label className={FIELD_LABEL_CLASS}>
            <span>
              Description <span className="text-[#e05a4a]">*</span>
            </span>
            <textarea
              required
              rows={2}
              value={serviceDescription}
              onChange={(e) => setServiceDescription(e.target.value)}
              placeholder="What was sold — package, unit, service scope"
              className={`${INPUT_CLASS} resize-y`}
            />
          </label>
        </fieldset>

        <fieldset className="px-6 py-5">
          <legend className="mb-3.5 text-[11.5px] tracking-[1.1px] text-[#4f9c99]">FINANCIAL BREAKDOWN</legend>
          <div className="grid gap-x-4.5 gap-y-3.5 sm:grid-cols-2">
            <label className={FIELD_LABEL_CLASS}>
              <span>
                Amount Received (PKR) <span className="text-[#e05a4a]">*</span>
              </span>
              <input
                required
                type="number"
                min="0"
                value={amountReceived}
                onChange={(e) => setAmountReceived(e.target.value)}
                placeholder="0"
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </label>
            <label className={FIELD_LABEL_CLASS}>
              <span>Payable Amount (PKR)</span>
              <input
                type="number"
                min="0"
                value={payableAmount}
                onChange={(e) => setPayableAmount(e.target.value)}
                placeholder="0"
                className={`${INPUT_CLASS} tabular-nums`}
              />
            </label>
            <label className={FIELD_LABEL_CLASS}>
              <span>Payment Method</span>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className={`${INPUT_CLASS} cursor-pointer`}
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
            <label className={FIELD_LABEL_CLASS}>
              <span>Settlement Date</span>
              <input
                type="date"
                value={dealDate}
                max={todayInputValue()}
                onChange={(e) => setDealDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </label>
            <label className={FIELD_LABEL_CLASS}>
              <span>Portfolio Category</span>
              <select
                value={dealCategory}
                onChange={(e) => setDealCategory(e.target.value)}
                className={`${INPUT_CLASS} cursor-pointer`}
              >
                {DEAL_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div
            className="mt-4 flex items-center justify-between gap-4 rounded-lg border border-[#bfe0dc] bg-[#eef8f7] px-4.5 py-3.5"
            aria-live="polite"
          >
            <span className="text-xs tracking-[1px] text-[#2f7d78]">CALCULATED GROSS PROFIT</span>
            <span className="text-[17px] font-medium tabular-nums text-[#2f7d78]">
              {profit === null ? "—" : formatMoney(profit)}
            </span>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="mt-4 w-full rounded-lg bg-[#3f8f8a] py-3 text-sm text-white transition-colors hover:bg-[#2f7d78] disabled:opacity-50"
          >
            {busy ? "Saving Deal…" : "Close Deal & Settle Revenue"}
          </button>
        </fieldset>
      </div>
    </form>
  );
}

function DealRecord({ deal }: { deal: NonNullable<ReturnType<typeof useDealForLead>["deal"]> }) {
  return (
    <div className="max-w-[840px] overflow-hidden rounded-xl border border-[#bfe0dc] bg-white">
      <div className="flex items-center gap-2.5 border-b border-[#f0f6f5] px-6 py-5">
        <CheckCircle2 className="shrink-0 text-[#3f8f8a]" size={20} />
        <div>
          <h3 className="text-lg font-medium text-[#2b3a39]">Confirmed Deal Record</h3>
          <p className="text-[12.5px] text-[#7e918f]">
            Settled {formatBusinessDate(deal.dealDate ?? deal.enteredAt)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-px bg-[#e0eeec] sm:grid-cols-4">
        {[
          ["CUSTOMER", deal.customer?.name || "—"],
          ["CONTACT", deal.customer?.phone ? formatPhone(deal.customer.phone) : "—"],
          ["METHOD", deal.paymentMethod || "—"],
          ["CATEGORY", deal.dealCategory || "—"],
          ["CITY", deal.customer?.city || "—"],
        ].map(([label, value]) => (
          <div key={label} className="min-w-0 bg-white px-5 py-3">
            <p className="text-[11px] tracking-[0.6px] text-[#7e918f]">{label}</p>
            <p className="mt-1 truncate text-sm text-[#2b3a39]">{value}</p>
          </div>
        ))}
      </div>

      {deal.serviceDescription && (
        <div className="border-t border-[#f0f6f5] px-6 py-4">
          <p className="text-[11.5px] tracking-[1.1px] text-[#4f9c99]">PACKAGE / SERVICE</p>
          <p className="mt-1 text-[13.5px] text-[#3c4d4b]">{deal.serviceDescription}</p>
        </div>
      )}

      <div className="grid grid-cols-3 gap-3 border-t border-[#f0f6f5] px-6 py-5">
        <div className="rounded-lg bg-[#f7fbfa] px-3 py-2.5 text-center">
          <p className="text-[11px] tracking-[0.6px] text-[#7e918f]">RECEIVED</p>
          <p className="mt-0.5 text-sm tabular-nums text-[#2b3a39]">{formatMoney(deal.amountReceived)}</p>
        </div>
        <div className="rounded-lg bg-[#f7fbfa] px-3 py-2.5 text-center">
          <p className="text-[11px] tracking-[0.6px] text-[#7e918f]">PAYABLE</p>
          <p className="mt-0.5 text-sm tabular-nums text-[#2b3a39]">{formatMoney(deal.payableAmount)}</p>
        </div>
        <div className="rounded-lg border border-[#bfe0dc] bg-[#eef8f7] px-3 py-2.5 text-center">
          <p className="text-[11px] tracking-[0.6px] text-[#2f7d78]">NET PROFIT</p>
          <p className="mt-0.5 text-sm font-medium tabular-nums text-[#2f7d78]">{formatMoney(deal.profit)}</p>
        </div>
      </div>
    </div>
  );
}
