/**
 * Lead temperature — Hot / Cold.
 *
 * Temperature is **derived, not stored**. Every lead already carries the two
 * facts the rule needs (its pipeline stage and how many follow-ups it has
 * taken), so computing it on read means it can never go stale the way a
 * denormalised flag would: log the tenth follow-up and the lead is cold on the
 * next render, with no sweep, no cron and no backfill for the leads that
 * already exist.
 *
 * A user can still overrule the rule from the detail pane — a rep who has just
 * had a promising call knows something the follow-up count does not. That
 * choice is stored as `temperatureOverride` and wins until it is cleared, at
 * which point the lead goes back to following the rule.
 *
 * Dependency-free on purpose, so the unit tests can run it under raw
 * `node --experimental-strip-types`.
 */

import type { LeadStatus } from './leadStatus';

export type LeadTemperature = 'HOT' | 'COLD';

/**
 * Follow-ups after which a lead that has not progressed is written off as cold.
 *
 * Ten was the owner's figure. It is deliberately a constant rather than a
 * literal in the predicate: when the number moves, the chip counts, the row
 * pills and the explanatory copy all move with it.
 *
 * **What "no response" actually means here.** The system has no way to know
 * whether a client picked up, replied, or was interested — there is no
 * telephony or inbox integration, and a follow-up note is free text. The only
 * signal that a lead responded is the one the rep already gives it: moving the
 * pipeline stage. So the rule reads the *stage*, not the conversation — ten
 * follow-ups and the lead is still parked below Interested means ten attempts
 * that produced nothing the rep thought worth advancing for.
 */
export const COLD_FOLLOW_UP_THRESHOLD = 10;

/**
 * Stages that mean the deal is close — the client is engaged and the
 * conversation is about terms, not about whether they are interested at all.
 */
export const HOT_STATUSES: LeadStatus[] = ['INTERESTED', 'NEGOTIATION'];

/**
 * Stages that show the lead *did* engage, so no number of follow-ups makes
 * them cold. Someone you have called fifteen times who is now negotiating is
 * the opposite of a dead lead.
 */
const PROGRESSED_STATUSES: LeadStatus[] = ['INTERESTED', 'NEGOTIATION', 'CLOSED_WON'];

/** Finished. A closed lead is history and carries no temperature either way. */
const CLOSED_STATUSES: LeadStatus[] = ['CLOSED_WON', 'CLOSED_LOST', 'NOT_INTERESTED'];

/** Nobody has worked these yet, so there is nothing to be warm or cold about. */
const INTAKE_STATUSES: LeadStatus[] = ['NEW', 'UNASSIGNED_NO_CAPACITY'];

export const TEMPERATURE_LABELS: Record<LeadTemperature, string> = {
  HOT: 'Hot',
  COLD: 'Cold',
};

export interface TemperatureInput {
  status: string;
  followUpCount?: number | null;
  /** Set by hand from the detail pane; overrules the rule below. */
  temperatureOverride?: LeadTemperature | null;
}

function has(list: LeadStatus[], status: string): boolean {
  return list.includes(status as LeadStatus);
}

/**
 * The rule, with nothing stored: what the lead's temperature is on the numbers
 * alone.
 *
 * `null` means neither — a lead being worked normally is not hot and not cold,
 * and painting every lead one of two colours would make both meaningless.
 */
export function autoTemperature(lead: TemperatureInput): LeadTemperature | null {
  if (has(CLOSED_STATUSES, lead.status) || has(INTAKE_STATUSES, lead.status)) return null;

  if (has(HOT_STATUSES, lead.status)) return 'HOT';

  const followUps = lead.followUpCount ?? 0;
  if (followUps >= COLD_FOLLOW_UP_THRESHOLD && !has(PROGRESSED_STATUSES, lead.status)) {
    return 'COLD';
  }

  return null;
}

/**
 * The temperature actually shown, and whether a person put it there.
 *
 * The `manual` flag is not decoration: it is what lets the pane offer "Auto"
 * as a way back. Without it, a lead pinned Hot in March would look identical
 * to one the rule called hot this morning, and nobody could tell which.
 *
 * A closed lead ignores its override. Otherwise a lead pinned Hot and then
 * lost would sit in the Hot filter forever.
 */
export function leadTemperature(lead: TemperatureInput): {
  value: LeadTemperature | null;
  manual: boolean;
} {
  if (has(CLOSED_STATUSES, lead.status)) return { value: null, manual: false };

  const override = lead.temperatureOverride ?? null;
  if (override === 'HOT' || override === 'COLD') return { value: override, manual: true };

  return { value: autoTemperature(lead), manual: false };
}

/** Convenience for the filter chips and counts. */
export function isHotLead(lead: TemperatureInput): boolean {
  return leadTemperature(lead).value === 'HOT';
}

export function isColdLead(lead: TemperatureInput): boolean {
  return leadTemperature(lead).value === 'COLD';
}

/**
 * Why this lead reads the way it does, in one sentence, for the detail pane.
 * A rule the user cannot see is a rule they will not trust.
 */
export function explainTemperature(lead: TemperatureInput): string {
  const { value, manual } = leadTemperature(lead);

  if (has(CLOSED_STATUSES, lead.status)) return 'Closed leads carry no temperature.';
  if (manual) return `Set to ${TEMPERATURE_LABELS[value!]} by hand. Choose Auto to follow the rule again.`;
  if (has(INTAKE_STATUSES, lead.status)) return 'Not worked yet — temperature starts once someone takes it.';

  if (value === 'HOT') return 'Automatically hot — the lead is at a closing stage.';
  if (value === 'COLD') {
    return `Automatically cold — ${lead.followUpCount ?? 0} follow-ups and the stage never reached Interested.`;
  }

  const remaining = COLD_FOLLOW_UP_THRESHOLD - (lead.followUpCount ?? 0);
  return remaining > 0 && remaining <= COLD_FOLLOW_UP_THRESHOLD
    ? `Being worked. Goes cold after ${remaining} more follow-up${remaining === 1 ? '' : 's'} unless the stage moves to Interested.`
    : 'Being worked.';
}
