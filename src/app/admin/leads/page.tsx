"use client";

import { Suspense } from "react";
import { LeadsWorkspace } from "@/components/leads/LeadsWorkspace";
import { FullPageSpinner } from "@/components/admin/AdminShared";

/**
 * The unified leads workspace.
 *
 * `LeadsWorkspace` reads `?filter=` through `useSearchParams`, which Next
 * requires to sit inside a Suspense boundary.
 */
export default function LeadsPage() {
  return (
    <Suspense fallback={<FullPageSpinner />}>
      <LeadsWorkspace />
    </Suspense>
  );
}
