"use server";

import { adminDb } from "@/lib/firebase/server";
import { verifyAuth, requireAdmin } from "@/lib/firebase/serverAuth";
import { runAction, UserFacingError, type ActionResult } from "@/lib/actionResult";
import { isTerminal, isUserSettable, type LeadStatus } from "@/lib/leadStatus";
import type { LeadTemperature } from "@/lib/leadTemperature";
import { parseMoney } from "@/lib/money";
import { toE164Digits } from "@/lib/phone";
import { FieldValue, Transaction } from "firebase-admin/firestore";
import {
  ADMIN_ASSIGN_WINDOW_MS,
  ACCEPT_WINDOW_MINUTES,
} from "@/lib/constants/distribution";
import { startOfKarachiDay, karachiDayKey, karachiMonthKey } from "@/lib/dates";
import { normalizeDealCategory } from "@/lib/constants/deals";

/**
 * Manual assignment inside the 5-minute window (FR-8, BR-4).
 *
 * Runs in a transaction with a status guard so it cannot race the cron sweep:
 * whichever of the two commits first wins, and the loser sees the changed
 * status and aborts. Without this, an admin clicking "Assign" at 4:59 could
 * overwrite an auto-assignment that landed at 5:00, leaving two employees
 * believing the lead is theirs.
 */
export async function assignLead(
  token: string,
  leadId: string,
  userId: string
): Promise<ActionResult> {
  return runAction("assignLead", async () => {
    const admin = await requireAdmin(token);

    await adminDb.runTransaction(async (t: Transaction) => {
      const leadRef = adminDb.collection("leads").doc(leadId);
      const leadSnap = await t.get(leadRef);

      if (!leadSnap.exists) {
        throw new UserFacingError("That lead no longer exists.");
      }

      const lead = leadSnap.data()!;
      if (lead.status !== "NEW" && lead.status !== "UNASSIGNED_NO_CAPACITY") {
        throw new UserFacingError(
          `This lead has already moved on — it is now ${lead.status.replace(/_/g, " ").toLowerCase()}. Use Reassign instead.`
        );
      }

      const employee = await readAssignableEmployee(t, userId);

      // An admin handing out a lead is a decision, not an offer: the lead is
      // accepted on the spot with no window to miss. Only the automatic lane
      // gives an employee a chance to decline.
      t.update(leadRef, {
        assignedUserId: userId,
        assignedAt: FieldValue.serverTimestamp(),
        acceptedAt: FieldValue.serverTimestamp(),
        // Baseline for the no-follow-up scan (FR-18) — the clock starts now.
        lastActivityAt: FieldValue.serverTimestamp(),
        distributionMethod: "MANUAL",
        status: "ACCEPTED",
        acceptDeadlineAt: FieldValue.delete(),
        adminAssignDeadlineAt: FieldValue.delete(),
        attemptedAssignees: FieldValue.arrayUnion(userId),
      });

      t.create(leadRef.collection("events").doc(), {
        type: "MANUALLY_ASSIGNED",
        actorUid: admin.uid,
        at: FieldValue.serverTimestamp(),
        meta: { assignedTo: userId, assigneeEmail: employee.email ?? null },
      });

      t.create(adminDb.collection('notifications').doc(), {
        type: 'NEW_LEAD_ASSIGNED',
        leadId: leadId,
        targetRole: 'employee',
        targetUid: userId,
        payload: { message: `${lead.name ?? leadId} has been assigned to you by an admin.` },
        createdAt: FieldValue.serverTimestamp(),
        readAt: null,
      });
    });
  });
}

/**
 * Admin override, available at any time (FR-11, BR-22).
 *
 * Clears the attempted-assignee list: the admin is making a deliberate choice,
 * so the anti-ping-pong exclusions from earlier automatic passes no longer apply.
 */
export async function reassignLeadManual(
  token: string,
  leadId: string,
  newUserId: string
): Promise<ActionResult> {
  return runAction("reassignLeadManual", async () => {
    const admin = await requireAdmin(token);

    await adminDb.runTransaction(async (t: Transaction) => {
      const leadRef = adminDb.collection("leads").doc(leadId);
      const leadSnap = await t.get(leadRef);

      if (!leadSnap.exists) {
        throw new UserFacingError("That lead no longer exists.");
      }

      const lead = leadSnap.data()!;
      if (isTerminal(lead.status)) {
        throw new UserFacingError("This lead is closed and cannot be reassigned.");
      }
      if (lead.assignedUserId === newUserId) {
        throw new UserFacingError("This lead is already assigned to that employee.");
      }

      const employee = await readAssignableEmployee(t, newUserId);

      // Admin override is a force accept, same as first assignment.
      t.update(leadRef, {
        assignedUserId: newUserId,
        assignedAt: FieldValue.serverTimestamp(),
        lastActivityAt: FieldValue.serverTimestamp(),
        acceptedAt: FieldValue.serverTimestamp(),
        distributionMethod: "MANUAL",
        status: "ACCEPTED",
        acceptDeadlineAt: FieldValue.delete(),
        adminAssignDeadlineAt: FieldValue.delete(),
        attemptedAssignees: [newUserId],
      });

      t.create(leadRef.collection("events").doc(), {
        type: "MANUALLY_REASSIGNED",
        actorUid: admin.uid,
        at: FieldValue.serverTimestamp(),
        meta: {
          previousAssignee: lead.assignedUserId ?? null,
          newAssignee: newUserId,
          assigneeEmail: employee.email ?? null,
        },
      });

      t.create(adminDb.collection('notifications').doc(), {
        type: 'NEW_LEAD_ASSIGNED',
        leadId: leadId,
        targetRole: 'employee',
        targetUid: newUserId,
        payload: { message: `${lead.name ?? leadId} has been reassigned to you by an admin.` },
        createdAt: FieldValue.serverTimestamp(),
        readAt: null,
      });
    });
  });
}

/**
 * Employee accepts a lead inside their accept window (FR-10, BR-7).
 *
 * Enforces three things the previous implementation left open: that the caller
 * is the assigned employee, that the lead is actually awaiting acceptance, and
 * that the window has not already closed.
 */
export async function acceptLead(token: string, leadId: string): Promise<ActionResult> {
  return runAction("acceptLead", async () => {
    const auth = await verifyAuth(token);

    await adminDb.runTransaction(async (t: Transaction) => {
      const leadRef = adminDb.collection("leads").doc(leadId);
      const leadSnap = await t.get(leadRef);

      if (!leadSnap.exists) {
        throw new UserFacingError("That lead no longer exists.");
      }

      const lead = leadSnap.data()!;

      if (auth.role !== "admin" && lead.assignedUserId !== auth.uid) {
        throw new UserFacingError("This lead is not assigned to you.");
      }
      if (lead.status === "ACCEPTED") {
        throw new UserFacingError("You have already accepted this lead.");
      }
      if (lead.status !== "ASSIGNED") {
        throw new UserFacingError("This lead is not waiting to be accepted.");
      }

      const deadline = lead.acceptDeadlineAt?.toDate?.() ?? lead.acceptDeadlineAt;
      if (deadline instanceof Date && deadline.getTime() < Date.now()) {
        throw new UserFacingError(
          `Your ${ACCEPT_WINDOW_MINUTES}-minute window for this lead has passed. It is being passed to the next employee.`
        );
      }

      t.update(leadRef, {
        status: "ACCEPTED",
        acceptedAt: FieldValue.serverTimestamp(),
        lastActivityAt: FieldValue.serverTimestamp(),
        acceptDeadlineAt: FieldValue.delete(),
      });

      t.create(leadRef.collection("events").doc(), {
        type: "LEAD_ACCEPTED",
        actorUid: auth.uid,
        at: FieldValue.serverTimestamp(),
        meta: { acceptedBy: auth.uid },
      });
    });
  });
}

/**
 * Status change by the assigned employee or an admin (FR-13).
 *
 * CLOSED_WON is rejected here on purpose: BR-18 requires every won deal to pass
 * through the Entry Module, so `closeDeal` is the only route into that status.
 */
export async function setLeadStatus(
  token: string,
  leadId: string,
  status: LeadStatus
): Promise<ActionResult> {
  return runAction("setLeadStatus", async () => {
    const auth = await verifyAuth(token);

    if (status === "CLOSED_WON") {
      throw new UserFacingError(
        "To mark a deal as won, use the Deal Entry tab so the customer record and amounts are captured."
      );
    }
    if (!isUserSettable(status)) {
      throw new UserFacingError("That status is managed by the system and cannot be set by hand.");
    }

    await adminDb.runTransaction(async (t: Transaction) => {
      const leadRef = adminDb.collection("leads").doc(leadId);
      const leadSnap = await t.get(leadRef);

      if (!leadSnap.exists) {
        throw new UserFacingError("That lead no longer exists.");
      }

      const lead = leadSnap.data()!;

      if (auth.role !== "admin" && lead.assignedUserId !== auth.uid) {
        throw new UserFacingError("This lead is not assigned to you.");
      }
      if (isTerminal(lead.status)) {
        throw new UserFacingError(
          "This lead is closed. Its record is kept as-is — add a follow-up note if something changed."
        );
      }
      if (lead.status === "ASSIGNED") {
        throw new UserFacingError("Accept this lead before updating its status.");
      }
      if (lead.status === status) {
        return;
      }

      t.update(leadRef, { status });

      t.create(leadRef.collection("events").doc(), {
        type: "STATUS_CHANGED",
        actorUid: auth.uid,
        at: FieldValue.serverTimestamp(),
        meta: { from: lead.status, to: status },
      });
    });
  });
}

/**
 * Pins a lead Hot or Cold by hand, or clears the pin.
 *
 * Temperature is normally derived on read (`lib/leadTemperature`), so nothing
 * is stored for a lead following the rule. This writes only the *exception* —
 * the rep who has had a call the follow-up count knows nothing about. Passing
 * `null` deletes the field, which is what puts the lead back under the rule;
 * writing `null` instead would leave a tombstone that reads as "someone made a
 * decision here" forever.
 */
export async function setLeadTemperature(
  token: string,
  leadId: string,
  temperature: LeadTemperature | null
): Promise<ActionResult> {
  return runAction("setLeadTemperature", async () => {
    const auth = await verifyAuth(token);

    if (temperature !== null && temperature !== "HOT" && temperature !== "COLD") {
      throw new UserFacingError("A lead can only be marked Hot or Cold.");
    }

    await adminDb.runTransaction(async (t: Transaction) => {
      const leadRef = adminDb.collection("leads").doc(leadId);
      const leadSnap = await t.get(leadRef);

      if (!leadSnap.exists) {
        throw new UserFacingError("That lead no longer exists.");
      }

      const lead = leadSnap.data()!;

      if (auth.role !== "admin" && lead.assignedUserId !== auth.uid) {
        throw new UserFacingError("This lead is not assigned to you.");
      }
      if (isTerminal(lead.status)) {
        throw new UserFacingError("This lead is closed — its temperature no longer applies.");
      }

      const current = (lead.temperatureOverride ?? null) as LeadTemperature | null;
      if (current === temperature) return;

      t.update(leadRef, {
        temperatureOverride: temperature ?? FieldValue.delete(),
      });

      t.create(leadRef.collection("events").doc(), {
        type: "TEMPERATURE_CHANGED",
        actorUid: auth.uid,
        at: FieldValue.serverTimestamp(),
        meta: { from: current ?? "auto", to: temperature ?? "auto" },
      });
    });
  });
}

/**
 * Loads a user and confirms they can receive leads.
 * Reads through the transaction so the check is part of the same snapshot.
 */
async function readAssignableEmployee(t: Transaction, uid: string) {
  const userSnap = await t.get(adminDb.collection("users").doc(uid));
  if (!userSnap.exists) {
    throw new UserFacingError("That employee no longer exists.");
  }

  const user = userSnap.data()!;
  if (user.role !== "employee") {
    throw new UserFacingError("Leads can only be assigned to employees.");
  }
  if (user.status === "DISABLED") {
    throw new UserFacingError("That employee is disabled and cannot receive new leads.");
  }

  return user;
}

/**
 * Manually create a lead (e.g. for importing old leads).
 */
export async function createLead(
  token: string,
  input: {
    name: string;
    phone?: string;
    email?: string;
    city?: string;
    status: LeadStatus;
    assignedUserId?: string | null;
    campaignId?: string | null;
    campaignName?: string | null;
    createdAt?: string; // ISO date string for backdating
    followUps?: Array<{ message: string; callMade: boolean; occurredAt: string }>;
    deal?: {
      serviceDescription: string;
      amountReceived: number;
      payableAmount: number;
      paymentMethod: string;
      dealDate: string;
      dealCategory?: string;
      notes?: string;
    };
  }
): Promise<ActionResult<{ leadId: string }>> {
  return runAction("createLead", async () => {
    const admin = await requireAdmin(token);
    const name = input.name.trim();
    if (!name) throw new UserFacingError("Enter the lead's name.");
    const isTerminalStatus = input.status === "CLOSED_WON" || input.status === "CLOSED_LOST" || input.status === "NOT_INTERESTED";
    // Naming an assignee at creation is an admin decision, so the lead is
    // accepted immediately rather than offered with a window (BR-4 override).
    const effectiveStatus: LeadStatus = input.assignedUserId && !isTerminalStatus ? "ACCEPTED" : input.status;
    let employeeEmail: string | null = null;

    // Validate assignee if provided
    if (input.assignedUserId) {
      const userSnap = await adminDb.collection("users").doc(input.assignedUserId).get();
      if (!userSnap.exists || userSnap.data()?.role !== "employee") {
        throw new UserFacingError("Selected assignee is not a valid employee.");
      }
      employeeEmail = userSnap.data()?.email ?? null;
    }

    const leadRef = adminDb.collection("leads").doc();
    const leadId = leadRef.id;

    // Parse creation date
    const creationTime = input.createdAt ? new Date(input.createdAt) : new Date();

    /*
     * Manual entry covers two very different things, and only one of them
     * belongs in the automatic priority lane.
     *
     * A lead typed in today is a live lead the admin happens to be entering by
     * hand, so it joins the lane like a Meta lead: it sits in the admin queue
     * for the assign window, then auto-distributes. A lead stamped with an
     * earlier date is a historical backfill — auto-assigning a months-old
     * record would put a 5-minute clock on someone for a lead that is already
     * cold. Those stay parked until an admin places them deliberately.
     */
    const isBackdated =
      Boolean(input.createdAt) && creationTime < startOfKarachiDay(new Date());

    const campaignId = input.campaignId?.trim() || null;
    const campaignName = input.campaignName?.trim() || null;

    await adminDb.runTransaction(async (t: Transaction) => {
      t.create(leadRef, {
        name,
        phone: input.phone?.trim() || null,
        email: input.email?.trim() || null,
        city: input.city?.trim() || null,
        customFields: {},
        source: campaignId ? "CAMPAIGN_IMPORT" : "MANUAL_ENTRY",
        status: effectiveStatus,
        assignedUserId: input.assignedUserId || null,
        attemptedAssignees: input.assignedUserId ? [input.assignedUserId] : [],
        campaignId,
        campaignName,
        adId: null,
        adName: null,
        adsetName: null,
        formId: null,
        pageId: null,
        createdAt: creationTime,
        lastActivityAt: creationTime,
        metaCreatedTime: null,
        ...(input.assignedUserId ? {
          assignedAt: creationTime,
          distributionMethod: "MANUAL",
          acceptedAt: creationTime,
        } : {}),
        ...(effectiveStatus === "NEW" && !input.assignedUserId && !isBackdated
          ? { adminAssignDeadlineAt: new Date(Date.now() + ADMIN_ASSIGN_WINDOW_MS) }
          : {}),
        ...(effectiveStatus === "CLOSED_WON" ? { closedAt: creationTime, closedDealId: leadId } : {})
      });

      // Write historical creation event
      t.create(leadRef.collection("events").doc(), {
        type: "MANUALLY_CREATED",
        actorUid: admin.uid,
        at: creationTime,
        meta: {
          leadId,
          assignedTo: input.assignedUserId || null,
          status: effectiveStatus
        },
      });

      if (input.assignedUserId) {
        t.create(leadRef.collection("events").doc(), {
          type: "MANUALLY_ASSIGNED",
          actorUid: admin.uid,
          at: creationTime,
          meta: { assignedTo: input.assignedUserId, assigneeEmail: employeeEmail },
        });
      }

      if (input.assignedUserId && effectiveStatus === "ACCEPTED") {
        t.create(adminDb.collection('notifications').doc(), {
          type: 'NEW_LEAD_ASSIGNED',
          leadId: leadId,
          targetRole: 'employee',
          targetUid: input.assignedUserId,
          payload: { message: `${name} has been assigned to you by an admin.` },
          createdAt: FieldValue.serverTimestamp(),
          readAt: null,
        });
      }

      // Write followups
      if (input.followUps && input.followUps.length > 0) {
        let lastActivity = creationTime;
        input.followUps.forEach((fu) => {
          const fuDate = new Date(fu.occurredAt);
          if (fuDate > lastActivity) lastActivity = fuDate;

          const fuRef = leadRef.collection("followUps").doc();
          t.create(fuRef, {
            message: fu.message.trim(),
            callMade: fu.callMade,
            callCount: fu.callMade ? 1 : 0,
            // An imported record has no timed duration, so it is activity but
            // never a Connect — the threshold cannot be verified after the fact.
            durationSeconds: 0,
            connect: false,
            meetingHeld: false,
            dayKey: karachiDayKey(fuDate),
            actorUid: input.assignedUserId || admin.uid,
            occurredAt: fuDate,
          });

          if (input.assignedUserId && fu.callMade) {
            t.set(
              adminDb
                .collection("users")
                .doc(input.assignedUserId)
                .collection("kpiMonths")
                .doc(karachiMonthKey(fuDate)),
              {
                monthKey: karachiMonthKey(fuDate),
                calls: FieldValue.increment(1),
                updatedAt: FieldValue.serverTimestamp(),
              },
              { merge: true }
            );
          }

          t.create(leadRef.collection("events").doc(), {
            type: "FOLLOW_UP_ADDED",
            actorUid: input.assignedUserId || admin.uid,
            at: fuDate,
            meta: { message: fu.message.trim(), callMade: fu.callMade },
          });
        });
        
        t.update(leadRef, { lastActivityAt: lastActivity });
      }

      // Write deal if CLOSED_WON
      if (input.status === "CLOSED_WON" && input.deal) {
        const dealRef = adminDb.collection("closedDeals").doc(leadId);

        const customerName = name;
        const phoneDigits = toE164Digits(input.phone) || null;
        const amountReceived = parseMoney(input.deal.amountReceived);
        const payableAmount = parseMoney(input.deal.payableAmount);
        const profit = amountReceived - payableAmount;
        
        let dealDate = creationTime;
        if (input.deal.dealDate) {
          const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.deal.dealDate.trim());
          if (match) {
             dealDate = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0));
          }
        }

        t.create(dealRef, {
          leadId,
          userId: input.assignedUserId || admin.uid,
          enteredByUid: admin.uid,
          customer: {
            name: customerName,
            phone: phoneDigits,
            email: input.email?.trim() || null,
            cnic: null,
            address: null,
            city: input.city?.trim() || null,
          },
          serviceDescription: input.deal.serviceDescription.trim(),
          paymentMethod: input.deal.paymentMethod || "Cash",
          dealCategory: normalizeDealCategory(input.deal.dealCategory),
          notes: input.deal.notes?.trim() || null,
          amountReceived,
          payableAmount,
          profit,
          campaignId,
          campaignName,
          source: campaignId ? "CAMPAIGN_IMPORT" : "MANUAL_ENTRY",
          dealDate,
          enteredAt: creationTime,
        });

        // Counted in the month the deal actually happened, so a backfilled
        // March sale lands in March rather than distorting this month's KPI.
        if (input.assignedUserId) {
          const dealMonth = karachiMonthKey(dealDate);
          t.set(
            adminDb
              .collection("users")
              .doc(input.assignedUserId)
              .collection("kpiMonths")
              .doc(dealMonth),
            {
              monthKey: dealMonth,
              registrations: FieldValue.increment(1),
              revenue: FieldValue.increment(amountReceived),
              portfolio: {
                [normalizeDealCategory(input.deal.dealCategory)]: FieldValue.increment(amountReceived),
              },
              updatedAt: FieldValue.serverTimestamp(),
            },
            { merge: true }
          );
        }

        t.create(leadRef.collection("events").doc(), {
          type: "DEAL_CLOSED",
          actorUid: admin.uid,
          at: dealDate,
          meta: {
            dealId: leadId,
            creditedTo: input.assignedUserId || admin.uid,
            amountReceived,
            payableAmount,
            profit,
          },
        });
      }
    });

    return { leadId };
  });
}
