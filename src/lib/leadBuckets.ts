/**
 * Buckets behind the leads workspace filter chips.
 *
 * The Active / New / Closed pages used to be three routes, each with its own
 * inline status predicate. They are one page now, so the predicates live here
 * — shared by the chips, the counts and the old-route redirects, and unit
 * tested so a status added to `leadStatus.ts` can't silently fall out of every
 * bucket.
 *
 * Each lead lands in exactly one of NEW / ACTIVE / CLOSED. TODAY cuts across
 * all three by creation date, so a lead can be both TODAY and ACTIVE.
 */

import type { LeadStatus } from './leadStatus';
import { resolveRange, withinRange, type DateRange } from './dates';

export type LeadFilterKey = 'ALL' | 'TODAY' | 'NEW' | 'ACTIVE' | 'CLOSED';

/** Chip order, left to right, as drawn in the design. */
export const LEAD_FILTER_ORDER: LeadFilterKey[] = ['ALL', 'TODAY', 'NEW', 'ACTIVE', 'CLOSED'];

export const LEAD_FILTER_LABELS: Record<LeadFilterKey, string> = {
  ALL: 'All',
  TODAY: 'Today',
  NEW: 'New',
  ACTIVE: 'Active',
  CLOSED: 'Closed',
};

/**
 * Leads that still need someone to pick them up.
 *
 * UNASSIGNED_NO_CAPACITY sits here rather than in ACTIVE: the old Active page
 * counted it as active, but it is a lead no employee has capacity for and it
 * needs the same manual-assignment action as a brand new lead. Grouping it
 * with NEW is what makes the buckets disjoint.
 */
export const INTAKE_STATUSES: LeadStatus[] = ['NEW', 'UNASSIGNED_NO_CAPACITY'];

/** Terminal states — the lead is finished and must not move again (PRD §7). */
export const CLOSED_LEAD_STATUSES: LeadStatus[] = ['CLOSED_WON', 'CLOSED_LOST', 'NOT_INTERESTED'];

export function isIntakeLead(status: string): boolean {
  return INTAKE_STATUSES.includes(status as LeadStatus);
}

export function isClosedLead(status: string): boolean {
  return CLOSED_LEAD_STATUSES.includes(status as LeadStatus);
}

/** Anything being actively worked: assigned, accepted, contacted, negotiating… */
export function isActiveLead(status: string): boolean {
  return !isIntakeLead(status) && !isClosedLead(status);
}

/** The single bucket a lead belongs to, ignoring date. */
export function bucketOf(status: string): Extract<LeadFilterKey, 'NEW' | 'ACTIVE' | 'CLOSED'> {
  if (isIntakeLead(status)) return 'NEW';
  if (isClosedLead(status)) return 'CLOSED';
  return 'ACTIVE';
}

interface BucketableLead {
  status: string;
  createdAt?: { toDate?: () => Date } | Date | null;
}

/**
 * Whether a lead belongs under a given chip.
 *
 * `todayRange` is passed in rather than recomputed per lead — resolving the
 * Karachi day boundary does Intl formatting, which is far too expensive to run
 * once per row on every keystroke.
 */
export function matchesLeadFilter(
  lead: BucketableLead,
  key: LeadFilterKey,
  todayRange?: DateRange
): boolean {
  switch (key) {
    case 'ALL':
      return true;
    case 'TODAY':
      return withinRange(lead.createdAt, todayRange ?? resolveRange('TODAY'));
    case 'NEW':
      return isIntakeLead(lead.status);
    case 'ACTIVE':
      return isActiveLead(lead.status);
    case 'CLOSED':
      return isClosedLead(lead.status);
    default:
      return true;
  }
}

/** Chip counts for one already search-filtered list. */
export function countByFilter(
  leads: BucketableLead[],
  todayRange?: DateRange
): Record<LeadFilterKey, number> {
  const range = todayRange ?? resolveRange('TODAY');
  const counts: Record<LeadFilterKey, number> = { ALL: 0, TODAY: 0, NEW: 0, ACTIVE: 0, CLOSED: 0 };

  for (const lead of leads) {
    counts.ALL += 1;
    counts[bucketOf(lead.status)] += 1;
    if (withinRange(lead.createdAt, range)) counts.TODAY += 1;
  }

  return counts;
}

/** Maps a retired route to the chip it should land on. */
export function filterFromLegacyPath(path: string): LeadFilterKey {
  if (path.endsWith('/new')) return 'NEW';
  if (path.endsWith('/closed')) return 'CLOSED';
  if (path.endsWith('/active')) return 'ACTIVE';
  return 'ALL';
}

/** Accepts a `?filter=` query value, falling back to ALL. */
export function parseFilterParam(raw: string | null | undefined): LeadFilterKey {
  const upper = (raw ?? '').toUpperCase();
  return (LEAD_FILTER_ORDER as string[]).includes(upper) ? (upper as LeadFilterKey) : 'ALL';
}
