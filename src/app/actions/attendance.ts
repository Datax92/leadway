"use server";

import { headers } from "next/headers";
import { adminDb } from "@/lib/firebase/server";
import { verifyAuth, requireAdmin } from "@/lib/firebase/serverAuth";
import { runAction, UserFacingError, type ActionResult } from "@/lib/actionResult";
import { karachiDayKey, karachiMonthKey } from "@/lib/dates";
import {
  classifyNetwork,
  clientIpFromHeaders,
  isValidIp,
  normalizeIp,
  type AttendanceNetwork,
  type AttendanceStatus,
} from "@/lib/attendance";
import { FieldValue, Transaction } from "firebase-admin/firestore";

export interface AttendanceConfig {
  /** Public IPs that count as the office. Empty means "not configured". */
  officeIps: string[];
}

export interface AttendancePingResult {
  dayKey: string;
  network: AttendanceNetwork;
  /** What the server saw the request come from — shown in Settings. */
  ip: string;
  firstActionAt: string;
  lastActionAt: string;
}

/** Document id per employee per day, so a ping is a single-document upsert. */
function attendanceDocId(uid: string, dayKey: string): string {
  return `${uid}_${dayKey}`;
}

async function readOfficeIps(): Promise<string[]> {
  const snap = await adminDb.collection("config").doc("attendance").get();
  const raw = snap.data()?.officeIps;
  return Array.isArray(raw) ? raw.map((v: unknown) => normalizeIp(String(v))).filter(Boolean) : [];
}

/**
 * Records that this employee was working, right now.
 *
 * Called on app load and on a slow heartbeat while the app stays open. The
 * first call of the day opens attendance, every call moves the closing time,
 * and the total is the span between them — so "Check In" and "Check Out" are
 * observed rather than declared, and there is no button to press from bed.
 *
 * The network label is decided **here**, from the request's own address. Doing
 * it in the browser would let anyone claim to be in the office by editing a
 * request, which would make the whole feature theatre.
 */
export async function recordAttendancePing(
  token: string
): Promise<ActionResult<AttendancePingResult>> {
  return runAction("recordAttendancePing", async () => {
    const auth = await verifyAuth(token);

    const requestHeaders = await headers();
    const ip = clientIpFromHeaders(requestHeaders);
    const network = classifyNetwork(ip, await readOfficeIps());

    const now = new Date();
    const dayKey = karachiDayKey(now);
    const ref = adminDb.collection("attendance").doc(attendanceDocId(auth.uid, dayKey));

    const saved = await adminDb.runTransaction(async (t: Transaction) => {
      const snap = await t.get(ref);
      const existing = snap.data();

      // Only ever moves forward. A stale request arriving late must not rewind
      // someone's check-out and shorten their day.
      const firstAt: Date = existing?.firstActionAt?.toDate?.() ?? now;
      const lastAt: Date =
        existing?.lastActionAt?.toDate?.() && existing.lastActionAt.toDate() > now
          ? existing.lastActionAt.toDate()
          : now;

      const minutes = Math.max(0, Math.floor((lastAt.getTime() - firstAt.getTime()) / 60_000));

      t.set(
        ref,
        {
          uid: auth.uid,
          email: auth.email ?? null,
          dayKey,
          monthKey: karachiMonthKey(now),
          firstActionAt: existing?.firstActionAt ?? now,
          lastActionAt: lastAt,
          workedMinutes: minutes,
          pingCount: FieldValue.increment(1),
          // The first network of the day is the one that counts. Someone who
          // starts in the office and later works from a phone still attended.
          network: existing?.network ?? network,
          lastNetwork: network,
          lastIp: ip || null,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );

      return { firstAt, lastAt, network: (existing?.network as AttendanceNetwork) ?? network };
    });

    return {
      dayKey,
      network: saved.network,
      ip,
      firstActionAt: saved.firstAt.toISOString(),
      lastActionAt: saved.lastAt.toISOString(),
    };
  });
}

/**
 * An admin correction — leave, a client-site day, a public holiday.
 *
 * The derived status is a default, not a verdict: only a person knows that a
 * quiet day was a site visit rather than an absence. The override is stored
 * beside the observed times, never over them, so the raw record stays intact.
 */
export async function setAttendanceOverride(
  token: string,
  uid: string,
  dayKey: string,
  status: AttendanceStatus | null,
  note?: string
): Promise<ActionResult> {
  return runAction("setAttendanceOverride", async () => {
    const admin = await requireAdmin(token);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(dayKey)) {
      throw new UserFacingError("That is not a valid date.");
    }

    const ref = adminDb.collection("attendance").doc(attendanceDocId(uid, dayKey));

    await ref.set(
      {
        uid,
        dayKey,
        monthKey: dayKey.slice(0, 7),
        overrideStatus: status ?? FieldValue.delete(),
        overrideNote: note?.trim() || FieldValue.delete(),
        overrideByUid: status ? admin.uid : FieldValue.delete(),
        overrideAt: status ? FieldValue.serverTimestamp() : FieldValue.delete(),
      },
      { merge: true }
    );
  });
}

/** The office network settings, for the admin Settings page. */
export async function getAttendanceConfig(
  token: string
): Promise<ActionResult<AttendanceConfig & { yourIp: string }>> {
  return runAction("getAttendanceConfig", async () => {
    await requireAdmin(token);
    const requestHeaders = await headers();

    return {
      officeIps: await readOfficeIps(),
      // Surfaced so the admin can fill the field with one click instead of
      // hunting for "what is my IP" on a third-party site.
      yourIp: clientIpFromHeaders(requestHeaders),
    };
  });
}

export async function setAttendanceConfig(
  token: string,
  officeIps: string[]
): Promise<ActionResult<AttendanceConfig>> {
  return runAction("setAttendanceConfig", async () => {
    await requireAdmin(token);

    const cleaned = Array.from(
      new Set((officeIps ?? []).map((ip) => normalizeIp(String(ip))).filter(Boolean))
    );

    for (const ip of cleaned) {
      if (!isValidIp(ip)) {
        throw new UserFacingError(`"${ip}" is not a valid IP address.`);
      }
    }
    if (cleaned.length > 10) {
      throw new UserFacingError("Ten office addresses is the maximum.");
    }

    await adminDb
      .collection("config")
      .doc("attendance")
      .set({ officeIps: cleaned, updatedAt: FieldValue.serverTimestamp() }, { merge: true });

    return { officeIps: cleaned };
  });
}
