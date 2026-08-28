"use server";

import { adminDb, adminAuth } from "@/lib/firebase/server";
import { requireAdmin } from "@/lib/firebase/serverAuth";
import { MIN_PRIORITY, MAX_PRIORITY } from "@/lib/constants/distribution";
import { normalizeJobTitle } from "@/lib/constants/roles";
import type { KpiTargets } from "@/lib/kpi";
import {
  normalizeTargets,
  recalculatePriorities,
  type PriorityChange,
} from "@/lib/server/recalcPriorities";
import { runAction, UserFacingError, type ActionResult } from "@/lib/actionResult";
import { FieldValue } from "firebase-admin/firestore";

export type { PriorityChange };

export interface CreateEmployeeInput {
  name: string;
  email: string;
  password: string;
  priority: number;
  /** Human job title shown in the directory. Not an access role. */
  jobTitle?: string;
  /** Employees can be created paused so they sit out the rotation until ready. */
  status?: "ACTIVE" | "DISABLED";
  /** Monthly KPI targets. Falls back to the company defaults when omitted. */
  targets?: Partial<KpiTargets>;
}

/**
 * Creates an employee account (FR-1, BR-1).
 *
 * The Auth user and the profile document are created together; if the profile
 * write fails the Auth user is removed again, so a half-created employee who
 * can sign in but has no role never exists.
 */
export async function createEmployee(
  token: string,
  input: CreateEmployeeInput
): Promise<ActionResult<{ uid: string }>> {
  return runAction("createEmployee", async () => {
    console.log("SERVER ACTION STARTED: createEmployee");
    let admin;
    try {
      admin = await requireAdmin(token);
      console.log("Admin verified:", admin.uid);
    } catch (e) {
      console.error("requireAdmin threw an error:", e);
      throw e;
    }

    const name = (input.name ?? "").trim();
    const email = (input.email ?? "").trim().toLowerCase();
    const password = input.password ?? "";
    const priority = normalizePriority(input.priority);
    const jobTitle = normalizeJobTitle(input.jobTitle);
    const status = input.status === "DISABLED" ? "DISABLED" : "ACTIVE";
    const targets = normalizeTargets(input.targets);

    if (!name) {
      throw new UserFacingError("Enter the employee's name.");
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new UserFacingError("Enter a valid email address.");
    }
    if (password.length < 8) {
      throw new UserFacingError("The password must be at least 8 characters.");
    }

    let userRecord;
    try {
      userRecord = await adminAuth.createUser({ email, password, displayName: name });
    } catch (error: unknown) {
      const code = (error as { code?: string })?.code;
      if (code === "auth/email-already-exists") {
        throw new UserFacingError("An account with that email already exists.");
      }
      if (code === "auth/invalid-password") {
        throw new UserFacingError("That password is not strong enough.");
      }
      throw error;
    }

    try {
      await adminAuth.setCustomUserClaims(userRecord.uid, { role: "employee" });

      await adminDb.collection("users").doc(userRecord.uid).create({
        name,
        email,
        role: "employee",
        jobTitle,
        priority,
        status,
        targets,
        // New joiners start on automatic priority; an admin pins them by
        // setting a priority by hand, which clears this flag.
        autoPriority: true,
        createdAt: FieldValue.serverTimestamp(),
        createdByUid: admin.uid,
      });
    } catch (error) {
      // Roll back so we never leave an account that can sign in but has no profile.
      await adminAuth.deleteUser(userRecord.uid).catch(() => {});
      throw error;
    }

    return { uid: userRecord.uid };
  });
}

/** Changes an employee's rotation priority (FR-1, BR-2). */
export async function setEmployeePriority(
  token: string,
  uid: string,
  priority: number
): Promise<ActionResult> {
  return runAction("setEmployeePriority", async () => {
    await requireAdmin(token);
    const next = normalizePriority(priority);

    const userRef = adminDb.collection("users").doc(uid);
    const snap = await userRef.get();
    if (!snap.exists || snap.data()?.role !== "employee") {
      throw new UserFacingError("That employee no longer exists.");
    }

    // Setting a priority by hand pins it. Otherwise the next KPI
    // recalculation would silently undo what the admin just did.
    await userRef.update({ priority: next, autoPriority: false });
  });
}

/** Puts an employee's lane priority back under KPI control (FR-1, BR-2). */
export async function setEmployeeAutoPriority(
  token: string,
  uid: string,
  auto: boolean
): Promise<ActionResult> {
  return runAction("setEmployeeAutoPriority", async () => {
    await requireAdmin(token);

    const userRef = adminDb.collection("users").doc(uid);
    const snap = await userRef.get();
    if (!snap.exists || snap.data()?.role !== "employee") {
      throw new UserFacingError("That employee no longer exists.");
    }

    await userRef.update({ autoPriority: Boolean(auto) });
  });
}

/** Sets one employee's monthly KPI targets. */
export async function setEmployeeTargets(
  token: string,
  uid: string,
  targets: Partial<KpiTargets>
): Promise<ActionResult<{ targets: KpiTargets }>> {
  return runAction("setEmployeeTargets", async () => {
    await requireAdmin(token);

    const userRef = adminDb.collection("users").doc(uid);
    const snap = await userRef.get();
    if (!snap.exists || snap.data()?.role !== "employee") {
      throw new UserFacingError("That employee no longer exists.");
    }

    const next = normalizeTargets(targets);
    await userRef.update({ targets: next });
    return { targets: next };
  });
}

/** Updates an employee's display name (FR-1). */
export async function setEmployeeName(
  token: string,
  uid: string,
  name: string
): Promise<ActionResult> {
  return runAction("setEmployeeName", async () => {
    await requireAdmin(token);

    const trimmed = (name ?? "").trim();
    if (!trimmed) {
      throw new UserFacingError("Enter a name.");
    }

    await adminDb.collection("users").doc(uid).update({ name: trimmed });
    await adminAuth.updateUser(uid, { displayName: trimmed }).catch(() => {});
  });
}

/** Updates comprehensive employee info (name, email, password, priority, targets). */
export async function updateEmployee(
  token: string,
  uid: string,
  input: {
    name?: string;
    email?: string;
    password?: string;
    priority?: number;
    jobTitle?: string;
    targets?: Partial<KpiTargets>;
  }
): Promise<ActionResult> {
  return runAction("updateEmployee", async () => {
    await requireAdmin(token);

    const name = input.name?.trim();
    const email = input.email?.trim().toLowerCase();
    const password = input.password;
    const priority = input.priority !== undefined ? normalizePriority(input.priority) : undefined;
    const jobTitle = input.jobTitle !== undefined ? normalizeJobTitle(input.jobTitle) : undefined;

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new UserFacingError("Enter a valid email address.");
    }
    if (password && password.length < 8) {
      throw new UserFacingError("The password must be at least 8 characters.");
    }

    const authUpdates: Record<string, string> = {};
    if (name !== undefined) authUpdates.displayName = name;
    if (email !== undefined) authUpdates.email = email;
    if (password) authUpdates.password = password;

    if (Object.keys(authUpdates).length > 0) {
      try {
        await adminAuth.updateUser(uid, authUpdates);
      } catch (error: unknown) {
        const code = (error as { code?: string })?.code;
        if (code === "auth/email-already-exists") {
          throw new UserFacingError("An account with that email already exists.");
        }
        if (code === "auth/invalid-password") {
          throw new UserFacingError("That password is not strong enough.");
        }
        throw error;
      }
    }

    const dbUpdates: Record<string, unknown> = {};
    if (name !== undefined) dbUpdates.name = name;
    if (email !== undefined) dbUpdates.email = email;
    if (priority !== undefined) {
      dbUpdates.priority = priority;
      dbUpdates.autoPriority = false; // Same pinning rule as setEmployeePriority.
    }
    if (jobTitle !== undefined) dbUpdates.jobTitle = jobTitle;
    if (input.targets !== undefined) dbUpdates.targets = normalizeTargets(input.targets);

    if (Object.keys(dbUpdates).length > 0) {
      const userRef = adminDb.collection("users").doc(uid);
      const snap = await userRef.get();
      if (!snap.exists || snap.data()?.role !== "employee") {
        throw new UserFacingError("That employee no longer exists.");
      }
      await userRef.update(dbUpdates);
    }
  });
}

/**
 * Disables an employee (FR-2, FR-3, BR-22).
 *
 * Never deletes. The Auth account is disabled so they cannot sign in, and
 * because `verifyAuth` checks for revocation their existing session stops
 * working immediately rather than lasting until the token expires. All of their
 * historical leads, follow-ups and deals stay exactly where they are.
 */
export async function disableEmployee(token: string, uid: string): Promise<ActionResult<{ openLeads: number }>> {
  return runAction("disableEmployee", async () => {
    const admin = await requireAdmin(token);

    if (uid === admin.uid) {
      throw new UserFacingError("You cannot disable your own account.");
    }

    const userRef = adminDb.collection("users").doc(uid);
    const snap = await userRef.get();
    if (!snap.exists) {
      throw new UserFacingError("That employee no longer exists.");
    }

    await adminAuth.updateUser(uid, { disabled: true });
    await adminAuth.revokeRefreshTokens(uid);
    await userRef.update({
      status: "DISABLED",
      disabledAt: FieldValue.serverTimestamp(),
      disabledByUid: admin.uid,
    });

    // Tell the admin how many leads now need rehoming (FR-3).
    const openLeads = await adminDb
      .collection("leads")
      .where("assignedUserId", "==", uid)
      .where("status", "in", ["ASSIGNED", "ACCEPTED", "CONTACTED", "FOLLOW_UP", "INTERESTED", "NEGOTIATION", "CLOSED_LOST", "CLOSED_WON", "DEAD"])
      .count()
      .get();

    return { openLeads: openLeads.data().count };
  });
}

/** Brings a disabled employee back (FR-2 — the missing half of disable). */
export async function enableEmployee(token: string, uid: string): Promise<ActionResult> {
  return runAction("enableEmployee", async () => {
    const admin = await requireAdmin(token);

    const userRef = adminDb.collection("users").doc(uid);
    const snap = await userRef.get();
    if (!snap.exists) {
      throw new UserFacingError("That employee no longer exists.");
    }

    await adminAuth.updateUser(uid, { disabled: false });
    await userRef.update({
      status: "ACTIVE",
      disabledAt: FieldValue.delete(),
      disabledByUid: FieldValue.delete(),
      reEnabledAt: FieldValue.serverTimestamp(),
      reEnabledByUid: admin.uid,
    });
  });
}

/**
 * Re-ranks the lane from this month's KPI performance.
 *
 * The work itself lives in `lib/server/recalcPriorities` so the nightly cron
 * runs exactly the same code path; this is only the admin-authorised entry.
 */
export async function recalculateEmployeePriorities(
  token: string
): Promise<ActionResult<{ changes: PriorityChange[]; evaluated: number }>> {
  return runAction("recalculateEmployeePriorities", async () => {
    const admin = await requireAdmin(token);
    const { changes, evaluated } = await recalculatePriorities(admin.uid);
    return { changes, evaluated };
  });
}

function normalizePriority(value: unknown): number {
  const priority = Math.floor(Number(value));
  if (!Number.isFinite(priority) || priority < MIN_PRIORITY || priority > MAX_PRIORITY) {
    throw new UserFacingError(
      `Priority must be a number between ${MIN_PRIORITY} and ${MAX_PRIORITY}.`
    );
  }
  return priority;
}
