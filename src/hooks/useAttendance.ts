'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase/client';
import { describeFirestoreError, type FirestoreTimestamp } from './useLeads';
import { IS_DEMO, useDemoState, demo } from '@/lib/demo/store';
import { karachiDayKey, karachiMonthKey } from '@/lib/dates';
import { recordAttendancePing } from '@/lib/clientActions';
import {
  attendanceRate,
  deriveStatus,
  WEEKLY_OFF_DAY,
  workedMinutes,
  type AttendanceNetwork,
  type AttendanceStatus,
} from '@/lib/attendance';

export interface AttendanceRecord {
  id: string;
  uid: string;
  dayKey: string;
  monthKey?: string;
  firstActionAt?: FirestoreTimestamp;
  lastActionAt?: FirestoreTimestamp;
  workedMinutes?: number;
  network?: AttendanceNetwork;
  lastIp?: string | null;
  overrideStatus?: AttendanceStatus;
  overrideNote?: string;
}

export interface AttendanceDay {
  day: number;
  dayKey: string;
  status: AttendanceStatus;
  network: AttendanceNetwork;
  minutes: number;
  firstAt: Date | null;
  lastAt: Date | null;
  isFuture: boolean;
}

/** How often the app tells the server the employee is still working. */
const HEARTBEAT_MS = 5 * 60_000;

function toDate(value: FirestoreTimestamp | undefined): Date | null {
  const date = value?.toDate?.();
  return date instanceof Date && !Number.isNaN(date.getTime()) ? date : null;
}

/**
 * Days in the given `YYYY-MM`, with the weekday each falls on.
 *
 * No timezone conversion: a calendar date's weekday is a property of the date
 * itself, so 2026-08-24 is a Monday everywhere. Reading it off a UTC date is
 * exact, and avoids the off-by-one a naive local-time construction would give.
 */
function monthDays(monthKey: string): { day: number; dayKey: string; weekday: number }[] {
  const [year, month] = monthKey.split('-').map(Number);
  const count = new Date(Date.UTC(year, month, 0)).getUTCDate();

  return Array.from({ length: count }, (_, index) => {
    const day = index + 1;
    return {
      day,
      dayKey: `${monthKey}-${String(day).padStart(2, '0')}`,
      weekday: new Date(Date.UTC(year, month - 1, day)).getUTCDay(),
    };
  });
}

/**
 * One employee's attendance for a month, plus the heartbeat that records it.
 *
 * The heartbeat is what makes attendance derived rather than declared: the
 * employee never presses anything, the app simply reports that they are working
 * while they have it open, and the server decides — from the request's own IP —
 * whether that is the office.
 */
export function useAttendance(uid: string | undefined, getIdToken: () => Promise<string>, monthKey?: string) {
  const [records, setRecords] = useState<AttendanceRecord[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const demoState = useDemoState();
  const month = monthKey ?? karachiMonthKey();
  const pinged = useRef(false);

  // Heartbeat. Fires once immediately so a day opens the moment someone starts,
  // then slowly, because the only thing later pings change is the closing time.
  useEffect(() => {
    if (!uid) return;

    let cancelled = false;
    const ping = async () => {
      try {
        if (IS_DEMO) {
          demo.recordAttendancePing(uid);
          return;
        }
        const token = await getIdToken();
        if (!cancelled) await recordAttendancePing(token);
      } catch (err) {
        // A failed ping costs a few minutes of recorded time, never the day.
        console.error('[useAttendance:ping]', err);
      }
    };

    if (!pinged.current) {
      pinged.current = true;
      void ping();
    }

    const interval = setInterval(() => void ping(), HEARTBEAT_MS);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [uid, getIdToken]);

  useEffect(() => {
    if (IS_DEMO || !uid) return;

    const unsubscribe = onSnapshot(
      query(
        collection(db, 'attendance'),
        where('uid', '==', uid),
        where('monthKey', '==', month)
      ),
      (snap) => {
        setRecords(snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }) as AttendanceRecord));
      },
      (err) => {
        console.error('[useAttendance]', err);
        setRecords([]);
        setError(describeFirestoreError(err));
      }
    );

    return () => unsubscribe();
  }, [uid, month]);

  const all = useMemo<AttendanceRecord[]>(() => {
    if (IS_DEMO) {
      return uid
        ? demoState.attendance.filter((r) => r.uid === uid && r.dayKey.startsWith(month))
        : [];
    }
    return records ?? [];
  }, [records, demoState.attendance, uid, month]);

  return useMemo(() => {
    const byDay = new Map(all.map((record) => [record.dayKey, record]));
    const todayKey = karachiDayKey();

    const days: AttendanceDay[] = monthDays(month).map(({ day, dayKey, weekday }) => {
      const record = byDay.get(dayKey);
      const firstAt = toDate(record?.firstActionAt);
      const lastAt = toDate(record?.lastActionAt);
      const minutes =
        record?.workedMinutes ?? workedMinutes(firstAt?.getTime(), lastAt?.getTime());

      let status: AttendanceStatus;
      if (record?.overrideStatus) {
        status = record.overrideStatus;
      } else if (dayKey > todayKey) {
        status = 'UNRECORDED';
      } else if (weekday === WEEKLY_OFF_DAY) {
        status = record ? deriveStatus(minutes, true) : 'OFF';
      } else {
        status = deriveStatus(minutes, Boolean(record));
      }

      return {
        day,
        dayKey,
        status,
        network: record?.network ?? 'UNKNOWN',
        minutes,
        firstAt,
        lastAt,
        isFuture: dayKey > todayKey,
      };
    });

    const today = days.find((d) => d.dayKey === todayKey) ?? null;
    const elapsed = days.filter((d) => !d.isFuture);

    return {
      days,
      today,
      rate: attendanceRate(elapsed.map((d) => d.status)),
      loading: IS_DEMO ? false : Boolean(uid) && records === null,
      error: IS_DEMO ? null : error,
    };
  }, [all, month, records, error, uid]);
}
