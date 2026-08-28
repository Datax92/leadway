import { useState, useEffect } from 'react';
import { collection, doc, query, where, onSnapshot } from 'firebase/firestore';
import { db } from '@/lib/firebase/client';
import { describeFirestoreError, type FirestoreTimestamp } from './useLeads';
import { IS_DEMO, useDemoState } from '@/lib/demo/store';
import { normalizeJobTitle } from '@/lib/constants/roles';

import type { KpiTargets } from '@/lib/kpi';

export interface EmployeeData {
  uid: string;
  name: string;
  email: string;
  priority: number;
  status: 'ACTIVE' | 'DISABLED';
  /** Human job title. Distinct from the auth role on the same document. */
  jobTitle: string;
  /** Monthly KPI targets. Absent on records predating the KPI module. */
  targets?: KpiTargets;
  /** False once an admin pins the priority by hand. Absent means automatic. */
  autoPriority?: boolean;
  /** 0–1, from the last recalculation. */
  kpiScore?: number;
  priorityRecalculatedAt?: FirestoreTimestamp;
  createdAt?: FirestoreTimestamp;
}

interface EmployeeState {
  employees: EmployeeData[];
  error: string | null;
}

/** The employee roster. Admin-only — Security Rules deny this query to everyone else. */
export function useEmployees(enabled = true) {
  const [state, setState] = useState<EmployeeState | null>(null);
  const demoState = useDemoState();

  useEffect(() => {
    if (IS_DEMO || !enabled) return;

    const q = query(collection(db, 'users'), where('role', '==', 'employee'));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const employees = snapshot.docs.map((doc) => {
          const raw = doc.data();
          return {
            uid: doc.id,
            name: raw.name || raw.email || 'Unnamed',
            email: raw.email || '—',
            priority: typeof raw.priority === 'number' ? raw.priority : 99,
            jobTitle: normalizeJobTitle(raw.jobTitle),
            status: raw.status === 'DISABLED' ? 'DISABLED' : 'ACTIVE',
            targets: raw.targets as KpiTargets | undefined,
            autoPriority: raw.autoPriority !== false,
            kpiScore: typeof raw.kpiScore === 'number' ? raw.kpiScore : undefined,
            priorityRecalculatedAt: raw.priorityRecalculatedAt,
            createdAt: raw.createdAt,
          } as EmployeeData;
        });

        // Active first, then by rotation priority, then by name.
        employees.sort((a, b) => {
          if (a.status !== b.status) return a.status === 'ACTIVE' ? -1 : 1;
          if (a.priority !== b.priority) return a.priority - b.priority;
          return a.name.localeCompare(b.name);
        });

        setState({ employees, error: null });
      },
      (err) => {
        console.error('[useEmployees]', err);
        setState({ employees: [], error: describeFirestoreError(err) });
      }
    );

    return () => unsubscribe();
  }, [enabled]);

  if (IS_DEMO) {
    return { employees: enabled ? demoState.employees : [], loading: false, error: null };
  }

  return {
    employees: enabled ? (state?.employees ?? []) : [],
    loading: enabled && state === null,
    error: enabled ? (state?.error ?? null) : null,
  };
}

/**
 * The signed-in user's own profile document.
 *
 * Security Rules allow `isSelf`, so this works for an employee as well as an
 * admin — the roster query above does not, because it reads the whole team.
 * Used for the dashboard greeting, which needs the person's real name rather
 * than the local part of their email address.
 */
export function useMyProfile(uid: string | undefined) {
  const [state, setState] = useState<{ key: string; name: string | null; targets?: KpiTargets } | null>(null);
  const demoState = useDemoState();
  const key = uid ?? 'idle';

  useEffect(() => {
    if (IS_DEMO || !uid) return;

    const unsubscribe = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        const raw = snap.data();
        setState({
          key: uid,
          name: typeof raw?.name === 'string' && raw.name.trim() ? raw.name.trim() : null,
          targets: raw?.targets as KpiTargets | undefined,
        });
      },
      (err) => {
        // An admin may legitimately have no profile document; that is not an
        // error worth surfacing, the greeting just falls back to their email.
        console.error('[useMyProfile]', err);
        setState({ key: uid, name: null });
      }
    );

    return () => unsubscribe();
  }, [uid]);

  if (IS_DEMO) {
    const account = demoState.employees.find((employee) => employee.uid === uid);
    return { name: account?.name ?? null, targets: account?.targets, loading: false };
  }

  const current = state?.key === key ? state : null;
  return { name: current?.name ?? null, targets: current?.targets, loading: Boolean(uid) && current === null };
}
