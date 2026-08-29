# CRM — Agent Context

Lead Management & CRM for Meta Ads intake, fair employee distribution, immutable follow-ups, and financial reporting. Admin + Employee roles.

## Docs (read before building)

| File | Purpose |
|------|---------|
| `PRD.md` | Product requirements, roles, business rules (BR-1–BR-22), functional reqs |
| `architecture.md` | Tech stack, Firestore model, assignment/accept timers, security |
| `docs/implementation-notes.md` | **Shipped vs planned** — Server Actions + cron sweep instead of Cloud Functions/Tasks |
| `docs/deployment-runbook.md` | Deploy steps |
| `docs/integrations/whatsapp-placeholder.md` | WhatsApp API seam (Phase 1 = click-to-chat) |

## Stack

- **Frontend:** Next.js App Router on Vercel (`src/app/`)
- **Backend:** Firebase (Auth, Firestore, Storage) — privileged writes via Server Actions (`src/app/actions/`)
- **Timers:** Deadline timestamps + `/api/cron/process-deadlines` (not in-memory `setTimeout`)
- **Meta intake:** `/api/webhooks/meta`

## Key business rules (do not deviate without sign-off)

- New leads → Admin **5-min** manual assign window → auto-distribution (priority + **8-lead rotation**)
- Assigned employee → **5-min** accept window → cascade down the priority lane + red flag on miss
- The **last employee in the lane is force-accepted** — no window, cannot decline
- **Admin assign / reassign / create-with-assignee are force accepts** — straight to ACCEPTED, no timer
- Employee priority scale is **1–10** (1 = front of the lane)
- Follow-ups are append-only (no edit/delete)

## Lead Distribution & Acceptance Workflow

- **5-minute Admin Window**: New leads sit in the Admin Dashboard for exactly 5 minutes allowing for manual assignment.
- **Auto-Distribution**: If unassigned after 5 minutes, the system auto-assigns the lead to active employees using Priority sorting (1 -> 10) and an **8-lead rotation logic** (after 8 consecutive leads, the next employee is selected). Rotation governs incoming volume only.
- **5-minute Acceptance Window**: The assigned employee has 5 minutes to click "Accept". On a miss the lead cascades strictly down the priority lane, skipping anyone who already let it expire (`resolveCascadeAssignee`).
- **Forced accept floor**: when one candidate remains — or everyone has had a turn — that employee (the lowest active priority) takes the lead with **no window and no way to decline**. A lead cannot reach `UNASSIGNED_NO_CAPACITY` while an active roster exists.
- **Admin actions bypass the lane**: assign, reassign, and create-with-assignee write `ACCEPTED` immediately. Only automatic distribution offers a window.
- **Manual entry splits by date**: created today → joins the lane; backdated before the start of the Karachi business day → historical backfill, stays parked for the admin.
- **Red Flags**: If an employee misses the accept window, the system records a `missedLeadsCount` increment and sends a detailed `RED_FLAG` notification with the lead and employee details to the admin.
- **Manual Reassignment Rules**: Admins can manually reassign leads at any time via the Admin dashboard, provided the lead is not in a Closed status ("Closed Won", "Closed Lost", "Not Interested"). Closed leads cannot be reassigned.
- Follow-ups are append-only (no edit/delete)
- Employees see only their own leads (enforced in rules + server actions)
- Profit = received − payable; net profit = gross − expenses
- Login requires credentials and role selection; routes to `/home` before redirecting to specific dashboard based on auth. Unauthorized access to `/home` redirects to login.
- Use `/admin` and `/employee` structures with isolated pages based on categories and subcategories in the sidebar (e.g. `/admin/leads/all`).
- Refactored monolithic dashboard pages into dedicated isolated components for distinct features (Lead Management, Employee Hub, Financials, Performance).
- Global layout wrapper handles primary navigation, user profile, and notifications.

## Design system (2026-08-21)

Tokens live in `src/app/globals.css` (`:root` + `@theme inline` for Tailwind v4).

### Color Palette (Light SaaS Theme)

| Token | Theme Value | Usage |
|-------|-------------|-------|
| `--color-background` | Slate 50 `#F8FAFC` | Page background |
| `--color-surface` | White `#FFFFFF` | Cards, headers, surfaces, inputs |
| `--color-primary` | Indigo 600 `#4F46E5` | Active tab underline, primary buttons, focus rings |
| `--color-success` | Emerald 500 `#10B981` | Profit, closed-won |
| `--color-critical` | Red 500 `#EF4444` | Loss, closed-lost, red flags, sign out |
| `--color-text-primary` | Slate 900 `#0F172A` | Primary text on surfaces |
| `--color-text-secondary` | Slate 500 `#64748B` | Secondary text, labels, hints |

*Note: All legacy color mappings (`--color-warm-bone`, `--color-ink-navy`, `--color-gold`, etc.) have been fully removed from the project in favor of native Tailwind utility classes (e.g., `bg-white`, `text-slate-900`, `text-indigo-600`).*

### Hard UI rules

1. **Logo text**: "CRM Admin" / "My workspace" must not wrap to two lines above 360px width. Icon-only display below 480px.
2. **Nav tabs**: Must use `overflow-x: auto` with visible scrollbar affordance below 900px width. Never cut off or overlap other elements.
3. **Text contrast**: Any text on dark backgrounds MUST use Slate 50 (`#F8FAFC`) or light gray (`#94A3B8`) minimum for 4.5:1 contrast ratio.
4. **Visibility**: Nothing may render with 0 opacity or a color identical to its background.
5. **Grid layouts**: KPI cards: 1 / 2 / 5 columns. Lead cards: 1 / 2 / 3 columns (`sm` / `lg` breakpoints).
6. **Modals**: Text contrast rules applied for labels (`text-slate-700`) and inputs.
7. **Tables**: Strict fluid width (`w-full`) to prevent horizontal scroll overflow on desktop.
8. **Sidebar**: Implemented custom subtle vertical scroll (`overflow-y-auto`).

### Component structure

- **Global Layout**: `GlobalLayout` (`src/components/GlobalLayout.tsx`) — top header, left sidebar navigation, user profile, notifications. Shared across Admin and Employee routes.
- **Logo**: Text hidden below 480px.
- **Floating Labels**: All search and filter inputs use a clean white background with floating labels.

## UI structure

### Global Sidebar Layout — `src/components/GlobalLayout.tsx`

Sidebar (Left) for navigation uses an accordion dropdown style for categories (Lead Management, Financials, etc.). Header (Top) for Search, Notifications, Profile dropdown.

### Filter bar + KPI cards

Admin: search above pills until `lg`; 5 KPIs from `useFinancials`. Employee: Status + Period same visual pattern.

### Lead cards — `src/components/LeadCard.tsx`

- Fields/actions unchanged; status badges for all 12 `LeadStatus` values
- Section headings via admin `LeadSection`: **`text-ink-navy`**

### Admin data tables — `src/components/ui/AdminTable.tsx`

Shared primitives: `TablePanel` (contained `overflow-x-auto`, gold scrollbar), `AdminTable` (`table-fixed`), `AdminTd`/`AdminTh`, `EmployeeStatusBadge` (blue/amber), `TabSectionHeading`.

Four restyled tables in `admin/page.tsx` (columns/data/sort unchanged):
- **Deal entries** — closedDeals fields per architecture §4.5
- **Employees** — priority, handled/missed/closed, profit, ACTIVE/DISABLED badge
- **Expenses** — title, category, amount, description, date
- **Reports** — employee performance + campaign performance

**Table color rules:** profit ≥0 → `text-profit-green`; missed >0 / expense amounts → `text-alert-red`; counts/revenue/default → `text-ink-navy`. No emerald/indigo over-coloring.

**Mobile:** `max-w-full` scroll container per table — page never scrolls horizontally. Numeric cols right-aligned + `tabular-nums`.

### Pages (Isolated Routes)

- `/home` — Splash screen with entrance animations and quick access cards.
- `/admin/leads/active` — Active Leads Pipeline
- `/admin/leads/new` — New Leads Queue & Manual Lead Import
- `/admin/leads/closed` — Converted / Closed Leads Archive
- `/admin/leads/campaigns` — Campaigns Management (Active running & old campaigns, period filter, table list view, details modal, add old campaign form)
- `/admin/employees/directory` — Employee Roster & Priorities
- `/admin/financials/deals` — Closed Deals Ledger
- `/admin/financials/expenses` — Expenses Ledger
- `/admin/financials/reports` — Performance Reports
- `/admin/accounts/*` — Accounts module (Committee, Investment, Capital Investments, Receivables, Personal Expense)
- `/admin/accounts/income-sheet` — Income Sheet Dashboard (Ledger aggregation of all revenue and expenses)
- `/employee/workspace/leads` — My Pipeline
- `/employee/performance/stats` — My Deals & Stats

## Repo map

See `files.md` for full tree.

## Session log

### 2026-08-20 — Pre-redesign audit (no code changes)

- Read `PRD.md`, `architecture.md`, `CLAUDE.md`; audited admin/employee pages; created `files.md`

### 2026-08-20 — Shared AppShell + design system

- Extracted duplicate headers into `AppShell`; nav scroll <900px; logo icon-only <480px
- Tokens + NotificationsPanel contrast; employee Deals stub fix
- Widths: 375 / 768 / 1280 — no nav overlap

### 2026-08-20 — Filter bar + KPI visual redesign

- No logic changes to filters/totals (architecture §4.5)
- Fixed `text-muted` on bone; KPI grid `1 → 2 → 5`
- Widths: 375 / 768 / 1280 — no filter/search overlap

### 2026-08-20 — Lead cards + section headings + timer states

- Consulted PRD BR-4/5/6/7 (5-min assign, 8-lead rotation, 10-min accept)
- **Found:** `LeadSection` used `text-white` on warm-bone — titles invisible, only count badge visible. **Fixed:** `text-ink-navy` + `text-slate` subtitle; verified headings render
- **Timer:** gold pill when `fractionRemaining ≥ 0.5`; alert-red when low/expired; text always `"M:SS left"` / `"Window closed"` (deadline math unchanged)
- **Status badges:** all 12 statuses from `leadStatus.ts`, consistent blue/amber (+ won/lost green/red)
- Card grid: `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3` (admin + employee)
- Widths: **375** (1 col) · **768** (2 col) · **1280** (3 col) — no overflow/clip

### 2026-08-20 — Admin tables visual redesign

- Consulted `architecture.md` §4.5 / closedDeals model — **no column, data, or sort/filter logic changes**
- New `src/components/ui/AdminTable.tsx` shared table shell + cell helpers
- Restyled Deal entries, Employees, Expenses, Reports (+ campaign sub-table)
- **Found:** dark `bg-slate-900` tables + `text-white` headings invisible on warm-bone page. **Fixed:** warm-bone panels, ink-navy headings
- **Found:** emerald/indigo on counts/conversion (over-colored). **Fixed:** only profit green + loss red
- Employee ACTIVE/DISABLED → status-blue / status-amber badges (not profit colors)
- Expense category → status-blue badge
- Contained horizontal scroll below 768px (`.admin-table-scroll`); `table-fixed` + right-aligned `tabular-nums`
- Widths tested: **375** · **768** — scroll inside panel, no page horizontal overflow
- **Still open:** extract shared FilterBar; split tab panels out of page files

### 2026-08-21 — Design system update to Slate/Emerald/Crimson palette

- Updated AppShell to use new design system CSS variables (`bg-surface`, `text-text-primary`, `text-surface`, `bg-primary`, `text-critical`, `ring-primary`)
- Made `NavTabConfig` and `AppShellProps` interfaces non-exported (not used outside AppShell.tsx)
- Fixed `EmployeeStatusBadge` to accept optional `label` prop for expense category display
- Verified all hard rules: text contrast on dark backgrounds (Slate 50 minimum), logo text non-wrapping above 360px / icon-only below 480px, nav tabs scroll below 900px, no zero opacity or identical background colors
- Build: zero warnings

### 2026-08-21 — Filter bar + KPI cards redesign with semantic tokens

- Redesigned filter bar (search, Period/Status/Employee/Campaign dropdowns) using semantic tokens from globals.css
- Updated `bg-warm-bone` → `bg-surface`, `text-ink-navy` → `text-text-primary`, `text-slate` → `text-text-secondary`
- Updated `border-gold` → `border-primary`, `ring-gold` → `ring-primary`, `focus:border-gold` → `focus:border-primary`
- Redesigned 5 KPI cards (Revenue, Payable, Gross Profit, Expenses, Net Profit) with semantic tokens
- Updated `text-profit-green` → `text-success`, `text-alert-red` → `text-critical`, `bg-warm-bone` → `bg-surface`
- Updated `TableCell` component to use semantic tokens for tone classes
- Updated `SelectPill`, `Banner`, `LeadSection` components to use semantic tokens
- KPI grid remains `grid-cols-1 sm:grid-cols-2 lg:grid-cols-5` (1 col <640px, 2 cols 640-1024px, 5 cols >=1024px)
- Filter dropdowns use responsive grid: `grid-cols-1 min-[400px]:grid-cols-2 sm:grid-cols-2 md:grid-cols-4 lg:flex`
- All financial metrics use `tabular-nums` for consistent alignment
- 4.5:1 contrast maintained: `text-text-secondary` on `bg-surface` passes contrast requirements
- Tested widths: **375px**, **768px**, **1280px** — no overlap, no clipping, no horizontal overflow
- No new components created; reused existing `SelectPill`, `Kpi`, `TableCell`
- Build: zero warnings

### 2026-08-21 — Table layout conflict fixes

- **Found:** Deal entries "CONTACT" column phone/email/address overlapping. **Fixed:** added `flex flex-col gap-1 text-sm` wrapper with truncate on email.
- **Found:** Expenses Amount + Description columns colliding. **Fixed:** added `min-w-[120px]` to headers, `px-4` padding to cells, semantic token styling to category badge.
- **Found:** "Performance & campaigns" index/Employee name overlapping. **Fixed:** added `flex items-center gap-3` to employee cell with separate index number.
- **Found:** Expense category badges squashed. **Fixed:** added `inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium` to badges.
- Build: zero warnings

### 2026-08-21 — Dark theme dropdowns and notification badges

- **Found:** Filter select dropdowns have white background with invisible text. **Fixed:** changed dropdown options to `bg-slate-900 text-slate-50` for dark theme consistency.
- **Found:** Notification bell badge looks like plain superscript. **Fixed:** styled as proper notification dot: `absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-600`.
- **Found:** Alert cards in notification popover have dark text on dark backgrounds, poor contrast. **Fixed:** updated popover background to `bg-slate-800 border-slate-700`; alert cards now `text-slate-200` with `text-slate-400` timestamps.
- **Found:** Modal form inputs have dark navy backgrounds (warm-bone) with dark text, unreadable. **Fixed:** updated Modal to use `bg-surface` with light theme; inputs now `bg-white text-slate-900 placeholder:text-slate-400` (high contrast).
- Build: zero warnings

### 2026-08-21 — Employee period filtering, reactive modal lead, auto follow-up timestamp & icon white text styling

- **Employee Period Filter:** Added `withinRange` filter to employee pipeline lead calculation so period dropdown works.
- **Reactive Modal Lead:** Updated LeadDetailModal calls in `employee/page.tsx` and `admin/page.tsx` to pass reactive live lead from `leads` array by ID match, ensuring status updates immediately update the modal view.
- **Select Option Dark Theme:** Added `colorScheme: "dark"` and inline option styling (`bg-slate-900 text-slate-50`) to modal select dropdowns.
- **Auto Follow-up Timestamp:** Removed manual datetime input from follow-up form and added automatic read-only current date-time display.
- **Icon White Text Styling:** Explicitly added `text-white shrink-0` to all Lucide icon components in `LeadDetailModal.tsx` and `LeadCard.tsx`, and wrapped link button text labels in `<span className="text-white font-medium">` to prevent global CSS link text color overrides.
- **Admin Employee Priority & Status:** Added explicit priority sorting (1..20, active first, name tie-break) and synchronous optimistic state (`localPriorities`, `localStatuses`) to `EmployeesTab` so changing priority or pausing/resuming an employee updates the UI with 0ms latency.
- **Admin Employee Filter:** Connected `employeeFilter` prop to `EmployeesTab` so selecting an employee in the global filter bar filters the employees table as well.
- **Employee Status Badge Fix:** Normalized status string evaluation in `EmployeeStatusBadge` to handle both lowercase and uppercase states, fixing the bug where active employees were incorrectly labeled as "Disabled".
- **Modal Fallback Keys:** Replaced shared `"none"` fallback keys in modal declarations with component-specific keys (`assign-modal-empty`, `lead-modal-empty`) to prevent React key collisions.
- **Admin File Structure Modularization:** Cleanly broke down the 1,190-line `src/app/admin/page.tsx` into modular components under `src/components/admin/` (`AdminShared.tsx`, `EmployeesTab.tsx`, `DealsTab.tsx`, `ExpensesTab.tsx`, `ReportsTab.tsx`, and `AssignModal.tsx`) with zero loss or alteration to application behavior or ranking computations.
- Build: zero warnings

### 2026-08-22 — Backend Auto-Reassignment & Red Flag implementation
- **8-Lead Rotation Bypass:** Added `bypassRotation` flag to `getNextAssigneeAndState` to determine next assignee purely by priority (without incrementing cycle state counts) during 10-minute accept window expirations.
- **Red Flag Alerts details:** Integrated lookup for the previous assignee's display name, incrementing the employee's `missedLeadsCount` persistently in Firestore, and creating detailed `RED_FLAG` notifications (containing employee name, lead name, time assigned, acceptance deadline, and reason).
- **TypeScript & Tests:** Resolved type mismatch errors in the newly created subpages and verified the entire auto-distribution suite passes.

### 2026-08-24 — Full UI skin redesign (frontend only)
- Replaced the global visual system in `src/app/globals.css` with a green Leadway theme, atmospheric gradients, modern typography (`Sora` + `Manrope`), and reusable motion utilities (`page-enter`, `stagger-in`, `card-lift`).
- Added `src/components/BrandLogo.tsx` and integrated branding into sidebar/header and login experience.
- Refreshed shared UI primitives used across all routes (`GlobalLayout`, `Modal`, `SelectPill`, `AdminShared`, `AdminTable`, `NotificationsPanel`, `LeadCard`, `LeadDetailModal`) so pages inherit the new design without touching backend/server actions.
- Added smoother transitions and form-control restyling (`crm-input`, `crm-select`, `crm-textarea`, `crm-btn`) while preserving all existing data wiring and integrations.

### 2026-08-24 — Authentic Purple & Logo Green Theme Integration & Live Firebase Setup
- **Primary Color Shift**: Updated primary theme color to match the **Leadway Green logo** (`#10B981` / `#15c58a` / `#0b7e5e`) across `globals.css`, `GlobalLayout.tsx`, and button/active state utilities.
- **Active / New / Closed Leads UI Redesign**: Overhauled `/admin/leads/*` with clean card wrappers, sleek search and period/status/assignee filter pills, structured SaaS tables with semantic status pill badges (Assigned = Blue, Negotiation = Amber, Interested = Emerald, etc.), and distinct action button styling (`View details`, `Reassign`).
- **Sidebar & Header Green Polish**: Updated sidebar active tabs, user profile badge gradients, and focus rings to the new brand emerald green.
- **Modal Alignment & Stacking Fixes**: Elevated `Modal` to `z-[70]`, widened `Modal` default layout for clean responsive forms, and fixed nested `AssignModal` layering.
- **Live Firebase Integration**: Connected live Firebase Web App and Service Account credentials for project `leadway-496cd`. Created initial administrator account (`chickenhead593@gmail.com`).

### 2026-08-24 — System Architecture Sync & Comprehensive Testing Specification
- Synchronized `architecture.md` file reference with all app routes, server actions, hooks, and accounting modules.
- Delivered exhaustive UI-driven end-to-end verification protocol covering all 22 core business rules.
- Documented Meta Ads webhook ingestion lifecycle, verification protocol, campaign attribution, and test script usage.

### 2026-08-25 — Live Dynamic Dashboard Stat Boxes Wiring
- Replaced static placeholder values in the top 3 cards on `/home` (`src/app/home/page.tsx`) with real live Firestore/Demo data streams.
- Admin view connected to **Total Revenue** (with deals count & profit), **Active Pipeline** (with new & pending accept counts), and **Conversion Rate** (won % against total leads).
- Employee view connected to **My Active Leads**, **My Closed Revenue**, and **My Win Rate**.
- Validated with Next.js production build (`npm run build` passed with 0 errors).

### 2026-08-25 — Historical Lead Import Form Overhaul & Validation
- Completely redesigned the **Historical Lead Import** modal form on [`src/app/admin/leads/new/page.tsx`](file:///c:/Users/Ammad/Downloads/crm-phase-2/crm/src/app/admin/leads/new/page.tsx):
  - Added grouped card sections: **Client Information**, **Pipeline State & Assignment**, **Historical Follow-ups & Notes**, and **Confirmed Deal Settlement**.
  - Built custom input fields with contextual icons (`User`, `Phone`, `Mail`, `MapPin`, `Calendar`, `DollarSign`, `Target`).
  - Added strict client-side validation rules (full name >= 2 chars, email pattern regex, phone digit length, deal settlement requirements, non-empty follow-up messages) with top error alert banners.
  - Implemented interactive follow-up note logger with phone call vs message toggle chips.
- Verified Next.js production build (`npm run build` passed with 0 errors).

### 2026-08-25 — Modern Custom DateTime & Date Picker Component
- **Custom `DateTimePicker` UI Primitives**: Created `src/components/ui/DateTimePicker.tsx` replacing clumsy native browser date-time pickers with a clean emerald-styled popover component.
  - Interactive calendar day grid with today indicator, selected state, and month navigation.
  - Time selector (12-hour, minutes, AM/PM toggle) for combined datetime modes.
  - Quick action bar with "Today / Set to Now", "Clear", and "Done" actions.
- **Global Integration**: Integrated `DateTimePicker` across `src/app/admin/leads/new/page.tsx` (creation date, follow-up timestamp, deal date), `src/components/admin/AdminShared.tsx` (`LabelledInput`), and `src/components/LeadDetailModal.tsx`.
- **Validation**: Verified TypeScript compilation with `npm run typecheck` passing with 0 errors.

### 2026-08-25 — Modern CustomSelect Dropdown Components & Lead Creation Direct Assignment Fix
- **`CustomSelect` UI Primitive**: Built `src/components/ui/CustomSelect.tsx` with floating backdrop popover, status pill badges, contextual icons, subtext descriptions, checkmark active states, and click-outside dismissal.
- **Form Integration**: Replaced native browser `<select>` elements for **Lead Status**, **Assign To Team Member**, and **Payment Method** on `src/app/admin/leads/new/page.tsx`.
- **Direct Lead Assignment Fix**: Fixed `createLead` in both `src/app/actions/leads.ts` and `src/lib/demo/store.ts` so when an employee is assigned at lead creation, the status automatically initializes to `ASSIGNED`, sets `distributionMethod: "MANUAL"`, initializes `acceptDeadlineAt`, and issues `NEW_LEAD_ASSIGNED` notifications rather than getting trapped in the unassigned `NEW` queue.
- **Validation**: `npm run typecheck` and `npm test` (31 unit tests) passed with 0 errors.

### 2026-08-25 — LeadDetailModal Portal Centering & Complete UI Redesign
- **Portal Rendering**: Moved `LeadDetailModal` to `createPortal(..., document.body)` with `document.body.style.overflow = "hidden"` lock, removing positioning/stacking context offset from table rows and navbar.
- **Modern Information Architecture**:
  - Redesigned top header with large avatar, status badge pill, lead source tags, WhatsApp/Call action buttons, and close button.
  - Added 4-card overview grid (Phone, Email, City/Area, Assignee + Reassign action) for instant legibility.
  - Integrated `CustomSelect` into the Pipeline Stage selector.
- **Validation**: `npm run typecheck` passed with 0 errors.

- **Validation**: `npm run typecheck` passed with 0 errors.

- **Validation**: `npm run typecheck` passed with 0 errors.

### 2026-08-25 — Direct Lead Creation Assignment & Review Timer Fix
- **Root Cause**: When a lead was created with an assignee from the import form, if `status` was not explicitly `"NEW"`, `effectiveStatus` remained non-`ASSIGNED` and `acceptDeadlineAt` was omitted. Because the employee dashboard filter strictly checks `status === "ASSIGNED"`, and `active/page.tsx` filters out non-accepted/new statuses, newly created leads were invisible to the employee until an admin manually clicked "Reassign".
- **Fix**:
  - In `src/app/actions/leads.ts` and `src/lib/demo/store.ts`: Enforced `effectiveStatus = "ASSIGNED"`, `acceptDeadlineAt = now + 10min`, `lastActivityAt = creationTime`, `distributionMethod = "MANUAL"`, `attemptedAssignees = [userId]`, `MANUALLY_ASSIGNED` event, and `NEW_LEAD_ASSIGNED` notifications for any non-terminal assigned lead.
  - In `src/app/admin/leads/new/page.tsx`: Synced assignee selection directly to `ASSIGNED` status.
- **Validation**: `npm run typecheck` and `npm test` (31 tests) passed with 0 errors.

### 2026-08-25 — Campaigns Option Under Lead Management & Lead Entry Campaign Selector
- **Campaigns Navigation**: Added "Campaigns" subitem under Lead Management in `src/components/GlobalLayout.tsx` (`path: "/admin/leads/campaigns"`, icon: `Megaphone`).
- **Campaigns Page (`/admin/leads/campaigns`)**:
  - Period filtering (`Today`, `This week`, `This month`, `All time`) using `SelectPill` and `resolveRange`.
  - Search input (by name, ID, platform, category) and status filter (`All`, `Active / Running`, `Completed / Old`, `Paused`, `Archived`).
  - Metric summary cards (Total Campaigns, Period Leads, Deals Won, Total Revenue, Net Profit, Avg Conversion Rate).
  - List view table displaying campaign metadata, timeline, period-filtered lead count, won deals, revenue, profit, and conversion rate.
  - **Campaign Details Dossier Modal**: Comprehensive modal showing full campaign metadata, high-level metrics, and interactive table of all attributed leads with one-click `LeadDetailModal` inspection.
  - **Add Old Campaign Modal**: Clean data entry form for historical marketing campaigns (name, platform, category, status, start/end dates, budget, historical aggregate leads count, historical revenue, and notes).
- **Lead Entry Campaign Selector**:
  - Added campaign dropdown selector (`CustomSelect`) to the Manual Lead Creation form on `/admin/leads/new` (`src/app/admin/leads/new/page.tsx`) to associate new/historical leads with running or archived campaigns.
  - Updated `createLead` across `src/app/actions/leads.ts`, `src/lib/demo/store.ts`, and `src/lib/clientActions.ts` to persist `campaignId` and `campaignName` to both lead documents and closed deals.
- **Hydration Warning Fix**:
  - Wrapped `<th>` children inside `<tr>` in `AdminThead` (`src/components/ui/AdminTable.tsx`) ensuring standard-compliant HTML table nesting.
- **Data Layer & Persistence**:
  - Created `src/app/actions/campaigns.ts` with `createCampaign` Server Action (Admin protected).
  - Created `src/hooks/useCampaigns.ts` with realtime Firestore listener + Demo store fallback and auto-discovery from `leads`.
  - Updated `src/lib/demo/store.ts` with seeded campaigns and `createCampaign` in-memory mutation.
  - Updated `src/lib/clientActions.ts` with `createCampaign` dispatcher.
- **Validation**: `npm run typecheck` (0 errors) and `npm test` (31 tests passing).
### 2026-08-27 — Unified Leads workspace + teal CRM theme

**Unified workspace** — `/admin/leads` replaces the Active / New / Closed routes with one
two-pane screen built to the approved teal design.
- `src/components/leads/LeadsWorkspace.tsx` — 372px list panel (search, All/Today/New/Active/Closed
  chips, Add Lead) + detail pane. Below `lg` the detail takes over the frame with a back arrow.
- `src/components/leads/LeadDetailPane.tsx` — sticky teal identity header, 4-cell facts strip,
  pipeline stage bar with a 6-segment track, and Follow-ups / Audit Trail / Deal Entry tabs.
  Only the tab body scrolls. Calls the **same** client actions as `LeadDetailModal` with identical
  payloads; that modal is untouched because 9 other routes still render it.
- `src/components/leads/AddLeadModal.tsx` — teal rebuild of the retired `/admin/leads/new` import
  form. All six validation rules and the full `createLead` payload preserved; the settlement block
  unfolds when status is Closed / Won, so deal-at-creation still works.
- `src/lib/leadBuckets.ts` — chip predicates shared by the chips, the counts and the redirects.
  Buckets are disjoint: `UNASSIGNED_NO_CAPACITY` sits in NEW (it needs the same manual-assign
  action) rather than in ACTIVE where the old page counted it.
- `src/lib/leadDisplay.ts` — avatar initials + status ring colour.
- `/admin/leads/{active,new,closed}` are now `redirect()` stubs into `?filter=…`; `/home` tiles
  link straight to the filtered URL. The chip lives in the URL and is derived, never mirrored
  into state.

**Theme** — the app's accent ran through `emerald-*`, so the emerald ramp itself is redefined to
the design's teal in `@theme` (`500 #4f9c99`, `600 #3f8f8a`, `700 #2f7d78`). Every page inherits
it without a 60-file sweep. Login page `blue-*` remapped to the same ramp. Font is now Poppins.

**Two pre-existing CSS bugs fixed (root cause of the "invisible UI" reports):**
1. Element defaults (`body`, `h1`–`h6`, `a`, `input`) were declared **unlayered**. Tailwind v4 emits
   utilities inside `@layer utilities`, and unlayered rules beat layered ones regardless of
   specificity — so `h1 { font-size: 2.25rem }` silently overrode `class="text-base"` and
   `a { color: teal }` overrode `class="text-white"`, making link icons invisible on teal. Now
   wrapped in `@layer base`.
2. The global focus rule read `outline: none; ring: 2px; …`. `ring` is a Tailwind utility name, not
   a CSS property, so only `outline: none` applied — removing the focus indicator app-wide.
   Rewritten with real `outline` properties.

**Motion** — `lead-pane-in` (detail slides in left→right, replayed per lead via `key`),
staggered `lead-row-in`, `lead-tab-in` crossfade, `stage-dot-in`. All 220–420ms, transform/opacity
only, and fully disabled under `prefers-reduced-motion`.

- **Validation**: `npm run typecheck` (0 errors), `npm test` (31 pass), `npm run build` (31 routes),
  `eslint src` unchanged at 11 pre-existing errors (0 new). Verified in a real browser at
  1440 / 768 / 390 — no horizontal overflow; create-lead, follow-up, and stage-change round-trips
  all confirmed against the demo store.

### 2026-08-27 — Priority lanes: 5-min cascade + forced accept

**Signed off with the owner**, replacing the BR-7 10-minute window and the 1..20 scale.

- `src/lib/constants/distribution.ts` — one definition of both windows (5 min admin assign,
  5 min accept), the 1–10 priority scale, and the minute figures used in user-facing copy, so
  the words can never drift from the clock. Five files used to redeclare these.
- `resolveCascadeAssignee()` in `src/lib/distribution.ts` — the lane. On a lapsed accept window
  the lead steps strictly down the priority order, skipping anyone who already let it expire.
  **The lane has a floor:** when one candidate remains they are `forced` — assigned with no
  window and no way to decline. If everyone has had a turn, the lowest-priority active employee
  is the backstop on the same terms. A lead can no longer fall out into
  `UNASSIGNED_NO_CAPACITY` while an active roster exists. 9 new unit tests.
- **Rotation is unchanged for incoming volume.** Priority sets who starts each cycle and the
  cascade order; the 8-lead turn still spreads leads so P1 does not absorb everything. The
  cascade deliberately does not read or advance rotation counters — cleaning up a colleague's
  miss must not consume your turn.
- **Admin actions are force accepts.** `assignLead`, `reassignLeadManual` and `createLead` with
  an assignee now write `ACCEPTED` + `acceptedAt` and delete `acceptDeadlineAt`. An admin
  handing out a lead is a decision, not an offer. Only the automatic lane gives a window.
  Admin's button in the detail pane reads "Force Accept".
- **Manual entry splits by date.** A lead typed in today joins the lane like a Meta lead (admin
  window, then auto-distribution); one stamped before the start of the Karachi business day is a
  historical backfill and stays parked, because putting a 5-minute clock on a months-old record
  helps nobody. `isBackdated` in `leads.ts` and the demo store.
- The 5-minute admin assign window is retained (BR-4 unchanged).
- `FORCE_ACCEPTED` audit event added, labelled in both detail views.

**Found, pre-existing, not fixed** (outside this change, flagged to the owner): in demo mode
`AuthContext` hardcodes `loading: false` while the session restores through
`useSyncExternalStore` after hydration, so `useProtectedRoute` sees `user: null` on a hard page
load and bounces to `/home`. Soft navigation works. Real Firebase mode starts `loading: true`
and is unaffected.

- **Validation**: `typecheck` 0 errors, `test` 40/40 (31 → 40), `build` 32 routes, `eslint src`
  unchanged at 11 pre-existing errors. Verified in Chromium: admin assign takes a NEW lead to
  ACCEPTED with no accept banner; an auto-assigned lead shows "5 minutes to accept" with a Force
  Accept button; priority dropdown renders 1–10.

### 2026-08-28 — Employee Directory rebuilt to the teal design

Three screens rebuilt pixel-to-reference: the directory list, Add Employee, and the
employee performance dossier.

- `src/components/employees/employeeChrome.tsx` — shared `TealHeader`, `StatStrip`,
  `WonLost`, `LeadStatusPill`, `EmployeeStatePill`. All three screens render the same
  teal bar and figure strip, so they cannot drift. `StatStrip` has a `dense` variant:
  six figures in a modal drop to 21px rather than letting "Rs 1,650,000" ellipsise
  into a wrong number.
- `src/components/employees/AddEmployeeModal.tsx` — teal header, Generate button
  (crypto random, unambiguous alphabet), show/hide password, Role select, Active /
  Inactive segmented control, lane priority.
- `src/components/employees/EmployeeDetailModal.tsx` — identity header with status +
  priority pills and `email · role · joined`, 6-figure strip, and Assigned Leads /
  Deals Closed / Activity tabs.
- Directory page is full-bleed with a search + All/Active/Inactive segmented filter.
  Headline totals describe the whole roster, not the filter — a number that moved on
  clicking "Inactive" would read as the team having shrunk.

**Schema:** employees gained `jobTitle` (`src/lib/constants/roles.ts`), distinct from the
auth `role` field on the same document — it carries no permissions. Threaded through
`createEmployee` / `updateEmployee`, the hook, metrics, clientActions and the demo store.
`createEmployee` also accepts a starting `status`, so an employee can be created paused.

**Activity tab** is reconstructed from each lead's own counters and timestamps. A true
per-action feed would mean reading every lead's `events` subcollection — a read per lead
on a modal opened from a table row.

- **Validation**: `typecheck` 0 errors, `test` 40/40, `build` 32 routes, `eslint src`
  unchanged at 11 pre-existing errors. Verified in Chromium at 1440 — no horizontal
  overflow, all three screens against the reference.

### 2026-08-28 — Day End Report dashboard + the KPI module

**What a KPI is here**, because the client asked and the code now depends on it:
MTD = month-to-date (the 1st until now), YTD = year-to-date (1 Jan until now), and a
KPI percentage is simply **actual ÷ target**. Every figure on the dashboard is that
one ratio, which is why `lib/kpi.ts` takes `actual` and `target` everywhere rather
than a pre-computed percentage.

Three metrics, each a count plus a target an admin sets:

| KPI | Counted from | Target |
|-----|--------------|--------|
| Connects | follow-ups with a typed call duration ≥ **1:10** | per employee, per month |
| Client Registration | closed deals (lead reaches CLOSED_WON) | per employee, per month |
| Meeting | follow-ups with the new "Meeting held" box ticked | per employee, per month |

Company defaults are 200 / 8 / 20 a month (`DEFAULT_KPI_TARGETS`), overridable per
person in the directory's Edit form. **YTD target = monthly target × months elapsed**,
so January is judged against one month and December against twelve.

**The connect rule (≥ 70s).** `CONNECT_MIN_SECONDS = 70`. There is no telephony
integration, so the employee types the duration into the follow-up form (minutes +
seconds) and the `connect` flag is computed **server-side** from it — never read from
the client payload, so the KPI cannot be inflated by a crafted request. `callMade`
without a duration is rejected. The form shows live whether the current figure will
count, and the saved banner says which way it went.

**One follow-up per lead per day.** Enforced in the `addFollowUp` transaction by an
indexed equality read on a new `dayKey` field (`YYYY-MM-DD` in Karachi, derived from
`occurredAt`), so it is a single-document lookup rather than a subcollection scan.
**Admins are exempt** — an admin correcting or back-filling a record is a different
act from an employee padding their activity count. The UI disables "Add Note" with a
"Logged Today" label rather than letting the write fail.

**Counters, not scans.** Follow-ups and deals increment
`users/{uid}/kpiMonths/{YYYY-MM}` inside the *same transaction* as the work they
count, so the figures cannot drift, and reading a year costs one small query instead
of a collection-group scan across every lead the employee ever touched. Counters are
credited to `lead.assignedUserId`, not the author — an admin filing on someone's
behalf must not move their own numbers, matching how `closeDeal` credits revenue.
Historical imports count in the month the work actually happened, so a backfilled
March deal lands in March instead of distorting this month.

**Automatic priority.** `kpiScore` weights the three attainments 40/40/20 with each
capped at 150% first — without the cap one runaway metric (788% on meetings) would
mask two failing ones. `recalculatePriorities` ranks the active roster by this month's
score and assigns lane priorities 1..N, best first. **Employees an admin has pinned
keep their priority**: setting one by hand sets `autoPriority: false`, otherwise the
next run would silently undo the admin's decision. Ties break on uid so repeated runs
do not shuffle the lane. Shared by the admin's "Recalculate Priority" button and a new
nightly cron (`/api/cron/recalculate-priorities`, 00:30 Karachi) so a manual run and a
scheduled one cannot produce different lanes.

**Deal category.** Deals now carry Rental / Installment / Investment
(`lib/constants/deals.ts`), captured at the point of sale because it cannot be
inferred afterwards from the amounts. Feeds "Current Portfolio (YTD)".

**The dashboard** (`/home`) is rebuilt as the Day End Report: "Hi {name}" — the real
name from the user's own profile document, falling back to a title-cased email local
part — a five-figure strip, Attendance, KPI (MTD) donuts, KPI (YTD) bars with a target
rule, Target Achieved (YTD), and the portfolio split. Admin sees the team summed
(targets add up too); an employee sees only their own. `components/dashboard/` holds
the primitives: a donut clamps its *arc* at 100% but prints the real number, because a
ring that wrapped twice would be indistinguishable from 100%.

**Attendance is layout only, by instruction.** Nothing reads or writes, no figure is
derived from lead data, and the panel says so on its face. The month grid is generated
from the calendar; when the backend lands, the only change is passing a real `days`
array — the shape is already a day record's shape.

**Found and fixed (from the previous round, caught by this round's browser test):**
opening Edit from the employee dossier put the edit form at `z-100` behind the
dossier's own `z-110` backdrop, so nothing in the form could be clicked. The dossier
now closes when Edit opens.

**Also fixed:** `useTeamKpi`'s per-employee listeners were being returned from inside
an `onSnapshot` callback, where the return value is discarded — that leaked a listener
per roster update. They are now held outside and torn down explicitly.

**Not built, deliberately:** the Add Employee form does not set targets (new employees
take the company defaults; the admin edits after). Historical imports never count as
Connects — the threshold cannot be verified after the fact.

- **Validation**: `typecheck` 0 errors, `test` 67/67 (40 → 67; 27 new covering the
  70-second boundary, the attainment cap, rank stability and month keys), `build` 33
  routes, `eslint src` down to 7 pre-existing errors (from 11; the two `any` in
  `employees.ts` went with the rewrite). Verified in Chromium at 1440 / 390: a call at
  1:05 reads "Not a connect", at 1:10 "Counts as a connect", the saved entry carries a
  Connect badge, a second same-day follow-up is refused, and cutting an employee's
  targets and recalculating moved two people in the lane.

### 2026-08-29 — Day End Report to the reference + attendance made real

**The dashboard is now the approved design**, not an approximation of it:
"Hi {name}" over "Day End Report", the teal Attendance bar with Check In /
Check Out / Total Working hr, MTD and YTD attainment tiles beside it, KPI–MTD
donuts, a grouped KPI–YTD chart with a legend and year pill, Target Achieved,
and Current Portfolio with letter badges and a total. `components/dashboard/
dayEndChrome.tsx` holds the primitives; every colour in `TEAL` is sampled from
the reference rather than guessed.

Two display rules worth keeping:
- A donut clamps its **arc** at one full circle but prints the real number, so
  310% reads 310% over a complete ring. A ring that wrapped twice would be
  indistinguishable from 100%.
- The bar chart's y-axis rounds to a "nice" ceiling (0 / 125 / 250), reserves
  14px of headroom so the top label is not clipped, and runs Jan–Dec always —
  a chart that grew a column each month would rescale itself every four weeks.

`formatCompactMoney` (`PKR 5.9M`) is used on the portfolio rows only; the exact
figure would crowd out the bar it labels and lives on the deals ledger anyway.

**Attendance is now real, and is not a "Mark Present" button.** That was the
explicit design constraint: a self-service check-in can be tapped from bed, so
the feature would have been theatre.

- **Presence is derived.** A heartbeat (`recordAttendancePing`, on load then
  every 5 minutes) opens the day on first activity and moves the closing time.
  Check In, Check Out and total hours are therefore *observed*. There is no
  control to press and nothing to falsify except by actually being at work.
- **Location comes from the network, checked server-side.** The office's public
  IP is compared against the request's own address in the Server Action. A
  browser-side check would be bypassed in seconds. `x-forwarded-for` is read
  **first-entry-first** — the last hop is the platform proxy, identical for
  every employee, so using it would make every day read the same.
- **Unconfigured is not the same as remote.** An empty allow-list reports
  `UNKNOWN` ("Unverified"), because a month of "Remote" must be
  distinguishable from a setting nobody has filled in.
- **Admin sets it in Settings → Office network**, with a "Use my current IP"
  button (the server reports what it sees), several addresses for a backup
  line, and validation that rejects `256.x`, leading zeros and text.
- Half days count as **half** in the attendance rate; counting them whole would
  let a month of two-hour appearances read as perfect attendance.
- `setAttendanceOverride` lets an admin correct a day (leave, client visit).
  The override is stored **beside** the observed times, never over them.

Firestore: `attendance/{uid}_{YYYY-MM-DD}`, read-scoped to self or admin,
server-write only.

**Schema:** `KpiTargets` gained `revenue` (monthly, default PKR 3,000,000) —
the denominator of Target Achieved. It is deliberately outside `KPI_METRICS`:
the three metrics measure activity and carry the score weights, this measures
the money they produced. `normalizeTargets` needed a per-field ceiling as a
result; one shared 100,000 cap silently clamped every money target.

**Fixed while building:** the demo attendance seed keyed off UTC days, so
between 19:00 and midnight UTC the "today" the app asks for did not exist in
the seed and the card rendered empty. Now keyed off the Karachi calendar, with
neither end of a day allowed to fall in the future.

- **Validation**: `typecheck` 0 errors, `test` 97/97 (67 → 97; 30 new covering
  proxy-header parsing, the IPv4-mapped IPv6 form, unconfigured-vs-remote,
  half-day weighting and the hours arithmetic), `build` 33 routes, `eslint src`
  unchanged at 7 pre-existing errors. Verified in Chromium at 1600: no
  horizontal overflow, zero console errors, the attendance card renders
  observed times with an Office badge, an invalid office IP is rejected and a
  valid one saves.

### 2026-08-29 — Day End Report rebuilt with inline styles (renders anywhere)

**Reported:** on the owner's machine the Attendance bar rendered with no teal
ground, white text turned dark, and the MTD/YTD tiles dropped below it.

**Cause:** the card's colours were Tailwind *arbitrary values*
(`bg-[#3d8b85]`, `text-white`, `rounded-[18px]`). Tailwind v4 only emits an
arbitrary value if its content scanner saw that exact string in a file it was
watching. A stale cache, a partial file copy, or a build that ran before these
components existed drops the rule silently — the element then has no
background, the heading falls back to the global `h1–h6 { color }` rule, and
the `lg:` grid never applies so the row collapses to one column. That is
exactly the reported symptom, and it is invisible in review because the code
looks correct.

**Fix:** the whole screen is now **inline-styled** — colours, sizes, radii,
gaps, borders. Inline styles cannot be missed by a scanner, so the dashboard
renders identically on any machine regardless of what the Tailwind build saw.
The only exception is the two responsive row rules, which cannot be expressed
inline; they are plain CSS (`.dayend-row-attendance`, `.dayend-row-split`) in
`globals.css`, not utilities. `T` in `dayEndChrome.tsx` is the single source
for every colour on the screen.

This is a deliberate departure from the app's Tailwind convention, justified by
the requirement that this one screen be exact on machines we do not control.

**Also reported:** every figure read 0% with
`FirebaseError: Missing or insufficient permissions` from `useAttendance` and
`useTeamKpi`. `attendance` and `users/{uid}/kpiMonths` are new collections whose
Security Rules had been written but **not deployed** — the live project was
still enforcing the previous ruleset. Resolved by `npm run deploy:rules`.

To stop that class of problem reading as real data, the dashboard now shows a
red banner naming the error and pointing at `npm run deploy:rules` whenever a
KPI or attendance read is denied. A wall of honest-looking zeros hiding a
permissions failure is worse than an error message.

- **Validation**: `typecheck` 0 errors, `test` 97/97, `build` 33 routes,
  `eslint src` unchanged at 7 pre-existing errors. Verified in Chromium at
  1500x1250 @2x for both roles: zero console errors, no horizontal overflow,
  and the Attendance section's *computed* background asserted as
  `rgb(61, 139, 133)` rather than trusted from a screenshot.

### 2026-08-29 — Dashboard layout driven by measured width, animated background removed

**Reported (second time):** the Attendance bar and the MTD/YTD tiles were still
stacking on the owner's machine, at a viewport of roughly 1835px — far past the
1120px media query that was supposed to put them side by side.

**Cause:** the previous round moved the card *colours* to inline styles but left
the two responsive rows as classes backed by rules in `globals.css`. Those rules
were not in the owner's compiled stylesheet, so the breakpoint never fired and
the page rendered its narrow layout on a wide screen. Same failure mode as the
arbitrary-value problem before it: a build artefact that silently lacks a rule.

**Fix:** the layout no longer reads any stylesheet. `useElementWidth` measures
the dashboard's own container with a `ResizeObserver` and the grid columns are
set inline from that number. Two consequences worth keeping:

- It cannot be broken by a stale or partial CSS build.
- It measures the **container**, not the viewport, so the split is correct
  whatever width the sidebar is taking — a viewport media query cannot know
  that.

The dead `.dayend-row-*` rules were removed from `globals.css`.

**Proportions:** the attendance bar and the tile pair now split 1.6 : 1, sampled
from the reference (1165px against 730px). The earlier `1fr auto` gave the tiles
22% of the row where the design gives them 37%.

**Animated background removed** from `/home` at the owner's request —
`<CursorGrid />` and its import are gone from `GlobalLayout`. It still renders on
the login page, which was not in scope. Asserted in the browser as
`document.querySelectorAll('canvas').length === 0` on the dashboard.

**Not done:** the owner supplied a Claude Design MCP link to the authoritative
`Day End Dashboard.dc.html`. `DesignSync` refused — design-system authorization
cannot be granted from a non-interactive session. Everything above is still
measured from the reference image, not the source file. To close that gap the
owner needs to run `/design-login` once from an interactive Claude Code session,
or attach the `.dc.html` directly.

- **Validation**: `typecheck` 0 errors, `test` 97/97, `build` 33 routes,
  `eslint src` unchanged at 7 pre-existing errors. Verified in Chromium at
  1835 / 1400 / 1100 / 900px: side-by-side down to a 900px container, stacked
  below, attendance background asserted `rgb(61, 139, 133)` at every width, zero
  canvases, zero console errors, no horizontal overflow.

### 2026-08-29 — Dashboard rebuilt from the design file itself

The owner supplied `Day End Dashboard.dc.html` directly (kept at
`docs/design/`). Everything before this was measured off a screenshot; this
round takes the values from the source. What that changed:

| | was (estimated) | design file |
|---|---|---|
| Typeface | Poppins | **Plus Jakarta Sans** |
| Greeting / subtitle | 40px / 28px | **30px / 25px**, weight 800 / 700 |
| Card radius | 18px | **12px** |
| Attendance ground | flat `#3d8b85` | **gradient** `#2f7d78 → #3f8f8a` + shadow |
| MTD / YTD tiles | nested flex beside attendance | **two separate grid columns**, `minmax(150px,212px)`, own gradients |
| Card surface | `#ffffff` | **`#fbfdfd`** with a `#dceae8` border |
| Chart scale | rounded to the data's peak | **fixed 0 / 500 / 1000**, bars 7px, plot 184px |
| Portfolio badge | circle | **34px rounded square, radius 9** |
| Portfolio bar | share of the total | **share of the largest category** |
| Card icons | Lucide | the design's **own SVG paths** |

**Fonts are per-design-file, not app-wide.** `Active Leads.dc.html` specifies
Poppins; `Day End Dashboard.dc.html` specifies Plus Jakarta Sans. Both are
authoritative for their own screens, so Jakarta is loaded as a second variable
(`--font-dashboard`) and applied only by the dashboard root. Swapping the global
face would have silently restyled every leads screen.

**The rings keep the design's own trick:** the arc is clamped to one full circle
while the printed number is not — the design's Connects gauge literally carries
`pct: 100, value: "310%"`. A ring that wrapped twice would be indistinguishable
from 100%.

**The chart's fixed 1000 ceiling is deliberate** and is what the design does. A
chart that rescaled to its own peak each month would make two months impossible
to compare.

**Colour is state-derived, matching the design's sample:** a KPI ring under
target is amber `#e0b44f`, at or over target it is the metric's teal; a Target
Achieved ring under target is `#c0574a`, at or over it is teal. The design shows
63% amber and 1.33% / 44.33% red, which those rules reproduce.

The floating call button from the design is wired rather than decorative — it
dials the lead currently waiting to be accepted, and is absent when there is
none.

- **Validation**: `typecheck` 0 errors, `test` 97/97, `build` 33 routes,
  `eslint src` unchanged at 7 pre-existing errors. Verified in Chromium at the
  design's own 1440px preview width, asserting the *computed* values rather than
  trusting a screenshot: attendance gradient `linear-gradient(135deg,
  rgb(47,125,120) 0%, rgb(63,143,138))`, radius `12px`, greeting `30px`,
  font-family `Plus Jakarta Sans`, 0 canvases, 0 overflow, 0 console errors.

### 2026-08-29 — Read-state shading + Hot / Cold leads

**Row shading by read state.** The lead list now has three tones on one teal
ramp: **unopened** `#e2f0ee` (mid), **opened** `#fbfdfd` (nearly the panel's
own white), **selected** `#c6e0dc` (deepest). Dark-to-light in that order so
the eye lands on new work first and on the current row instantly, with
everything already handled receding. A teal dot and screen-reader text ride
along with the shade — colour is never the only signal.

"Opened" is **per-browser, not a field on the lead** (`hooks/useOpenedLeads`).
It is a reading state, not a business fact: it changes on every click, differs
per person and nobody audits it. Storing it on the lead would mean a write per
row click, a rules change letting employees write to `leads` at all, and a
per-user map on a document five people share. Cost: a new browser or a cleared
cache shows everything unopened again — the failure that over-reports work
rather than hiding a lead nobody has seen. Served through
`useSyncExternalStore` (empty server snapshot, so hydration matches) rather
than an effect that seeds state.

**Hot / Cold.** `lib/leadTemperature.ts` — derived on read, nothing stored:

| | rule |
|---|---|
| **Hot** | stage is Interested or Negotiation — the closing stages |
| **Cold** | **10** follow-ups (`COLD_FOLLOW_UP_THRESHOLD`) without the stage reaching Interested |
| neither | anything else; most leads are simply being worked |

Deriving rather than denormalising means the tenth follow-up turns a lead cold
on the next render — no sweep, no cron, and every lead that already exists is
classified from the moment this ships. A lead that reached Interested or
Negotiation is **never** cold however many calls it took; fifteen calls that
ended in a negotiation is the opposite of a dead lead. Closed and unworked
intake leads carry no temperature at all.

`setLeadTemperature` writes only the **exception** — a Hot/Cold pin from the
detail pane's three-state control (Hot / Cold / **Auto**), for the rep who has
had a call the follow-up count knows nothing about. Clearing it deletes the
field rather than writing `null`, so a lead back under the rule leaves no
tombstone reading as "someone decided this". A closed lead ignores its pin,
otherwise one pinned Hot and then lost would sit in the Hot filter forever.
Audit event `TEMPERATURE_CHANGED`.

**Chips.** Hot and Cold added after Closed on both roles — they cut across the
pipeline rather than continuing it, so placing them among the stage chips would
suggest a lead moves *into* Hot the way it moves into Negotiation. An active
Hot/Cold chip wears its own colour, not the shared teal, to say which kind of
cut is in force. `matchesLeadFilter` answers them before `bucketOf`, since a
hot lead is also an active one.

**The admin's New chip is removed**, at the owner's request. Unassigned intake
is still first in All (the default chip, newest first), the notification bell
still fires on it, and `?filter=new` stays a valid deep link via
`parsableFiltersFor` — so `/admin/leads/new` and the /home tile keep working.
`urgentFilterFor('admin')` is now `null`: the red badge marked the intake
bucket, and moving it to a chip that does not mean "needs you" would be worse
than having none. **The employee's Pending chip stays** — it is the 5-minute
accept window, and hiding it would cost people leads.

Colours here are inline, not Tailwind arbitrary values, for the reason recorded
on 2026-08-29 above: a build whose scanner never saw the string renders the
element with no background at all.

**Demo seed:** `lead_1007` (Kamran Butt, No Response) chased to 12 follow-ups,
so the Cold filter has its archetype to show.

- **Validation**: `typecheck` 0 errors, `test` 118/118 (97 → 118; 21 new
  covering the threshold boundary, responsive-lead immunity, pinned-then-closed,
  a junk override value and never-both-temperatures), `build` 33 routes,
  `eslint src` unchanged at 7 pre-existing errors. Verified in Chromium at
  1500×1000 @2x against *computed* styles: unopened `rgb(226,240,238)`, opened
  `rgb(251,253,253)`, selected `rgb(198,224,220)` with a `rgb(63,143,138)`
  border; chips read All/Today/Active/Closed/Hot/Cold; Hot returned the
  Negotiation and Interested leads, Cold returned only the 12-follow-up one;
  pinning a Negotiation lead Cold moved it into the Cold filter. No horizontal
  overflow, zero console errors.

### 2026-08-29 — Notification bell fixed (employee `permission-denied`) + wording

**Reported:** `[useNotifications] FirebaseError: Missing or insufficient
permissions` from `useFinancials.ts:284`.

**Cause.** The hook read the *whole* unread `notifications` collection and
narrowed it in JavaScript — the code even said so: "Filter locally to avoid
requiring composite indexes for targetRole/targetUid". That cannot work.
Firestore checks a **list** query against the rules *before* running it and
rejects the whole query unless the query's own constraints prove every document
it could return is readable. With no `targetUid` / `targetRole` constraint there
is no such proof, so an employee's bell was denied outright and showed nothing.
An admin was unaffected — `isAdmin()` passes for every document, so the
unconstrained query *was* provable for them, which is why this only ever broke
on one side and went unnoticed.

**Fix.** The query is scoped to the reader, mirroring a clause of the rule:
admins `where('targetRole','==','admin')`, employees
`where('targetUid','==',uid)`. Two composite indexes added
(`targetRole|readAt|createdAt`, `targetUid|readAt|createdAt`) — the indexes the
original comment was avoiding, which is what made the shortcut look attractive.
The effect's dependency list was also wrong (`[enabled]` only), so it never
re-subscribed when uid/role arrived after auth resolved; it is now keyed on the
reader.

**Security fix in the same place.** The rule allowed any employee to read any
document with `targetRole == 'employee'`, so one employee could read another's
alerts and the lead names inside them. Every employee notification the server
writes also carries `targetUid`, so that clause is dropped: an employee now
reads only what is addressed to them. **Requires `npm run deploy:rules`.**
Demo mode was scoped identically — it was demonstrating the leak.

**Wording.** The Hot/Cold hint read "Cold after 10 unanswered follow-ups", which
claims knowledge the app does not have: there is no telephony or inbox
integration, so nothing can observe whether a client answered. The only
response signal is the one the rep already gives — moving the pipeline stage.
Copy now says "Cold after 10 follow-ups with no progress", and the explanation
names the actual test: "12 follow-ups and the stage never reached Interested".
A unit test asserts the string never says "unanswered" or "no response" again.

- **Validation**: `typecheck` 0 errors, `test` 118/118, `eslint src` unchanged
  at 7 pre-existing errors (one warning fewer — the bad dependency list).
  Verified in Chromium across three demo sign-ins: admin sees the two admin
  alerts, Ayesha sees only her own assignment alert, Bilal sees none, zero
  console errors. The rules and index changes cannot be exercised without a
  live project — deploy and confirm the bell on a real employee account.

### 2026-08-29 — Notification indexes: equality fields go in alphabetical order

**Reported:** after deploying, `The query requires an index` on
`notifications`, with a console link asking for
`readAt, targetRole, createdAt`.

**Cause — mine, from the previous entry.** I declared the two indexes in the
order the `where` clauses are written in the hook
(`targetRole, readAt, createdAt`). Firestore normalises a query's **equality**
fields alphabetically when matching it to an index, so it was looking for
`readAt, targetRole, createdAt` and never found it. The indexes deployed
successfully and were simply never used — which is why this failed *after* a
clean deploy rather than before one.

**The rule, for anything added here later:** equality fields first in
**alphabetical** order, then any range/inequality field, then the `orderBy`
field. The other twelve indexes in the file were already correct — every one
is a single equality plus an `orderBy`, an equality plus a range, or
`assignedUserId, status` which happens to be alphabetical already.

The two wrongly-ordered indexes are still live on the project doing nothing;
`firebase deploy` creates but never deletes, so they need removing by hand in
the console if the clutter matters.

**Also worth knowing:** `.firebaserc` is gitignored, so `npm run deploy:rules`
targets whatever project `firebase use` has selected. The runtime project (from
the error token) is `leadway-crm`, while `src/lib/firebase/server.ts` still
carries a hardcoded fallback of `leadway-496cd` for when
`FIREBASE_PROJECT_ID` / `NEXT_PUBLIC_FIREBASE_PROJECT_ID` are unset — a silent
wrong-project failure waiting to happen. Flagged, not changed: it affects
deployment config rather than this bug.

- **Validation**: `typecheck` 0 errors, `test` 118/118, `eslint src` unchanged
  at 7 pre-existing errors. The index definitions were checked against the
  console's own generated token, decoded field by field
  (`readAt ASC, targetRole ASC, createdAt DESC, __name__ DESC`), rather than
  reasoned about — the previous round's mistake was exactly a plausible-looking
  guess at this.

### 2026-08-29 — Employee KPI round-trip verified; call button no longer covers the total

Asked whether the employee dashboard actually works, so it was exercised rather
than reasoned about. One follow-up logged on an accepted lead (1:15 call +
Meeting Held), figures read before and after via soft navigation:

| | before | after | expected |
|---|---|---|---|
| Connects MTD | 125% | **126%** | +1 of 200 = +0.5% |
| Meeting MTD | 125% | **130%** | +1 of 20 = +5% |
| Client Registration | 138% | 138% | unchanged — no deal closed |
| MTD headline | 130.2% | **131.4%** | weighted 40/40/20 |
| Target Achieved | 155.83% | 155.83% | unchanged — no revenue |

Exactly the right figures moved and the right ones did not. Attendance
Check Out advanced during the session, confirming the heartbeat is live.

**Testing note for anyone repeating this:** demo state is module memory, so a
`page.goto` re-seeds the store and silently discards the write. The first two
attempts read unchanged figures for that reason, not because the increment was
broken. Navigate in-app.

**Found and fixed:** the floating call button is `position: fixed` at the
viewport's bottom-right, and at some scroll positions it landed exactly on the
"Total Portfolio" figure and hid it. The total row now reserves the button's
footprint — but only when the button is rendered, since padding it
unconditionally would leave every other user's total short of the card edge.
Asserted by bounding box: total ends at x=1389, button starts at x=1394.

**The thing that will look like a bug on the live project and is not:** there is
no backfill. `users/{uid}/kpiMonths/{YYYY-MM}` counters are incremented inside
the follow-up and deal transactions, so they only count work logged *since the
KPI module shipped*. Every follow-up and deal recorded before that was never
counted and no script exists to replay them. A real employee's dashboard
therefore starts at or near 0% and climbs only as new work is logged. A
backfill would mean walking every lead's `followUps` subcollection and every
`closedDeals` document, bucketing by Karachi month and crediting
`assignedUserId` — deliberately not written without a decision on whether
historical calls, whose duration was never recorded, may count as Connects.
They cannot be verified after the fact.

- **Validation**: `typecheck` 0 errors, `eslint src` unchanged at 7 pre-existing
  errors. Verified in Chromium at 1500×1400 @2x as an employee: zero console
  errors, every panel populated, KPI deltas as tabulated above.

### 2026-08-29 — Security Rules now have tests; `closedDeals` get fixed

**Reported:** `[useDealForLead] FirebaseError: Missing or insufficient
permissions`, alongside the two index errors (those are the previous entry's
fix, not yet deployed — the console tokens decode to exactly the definitions now
in `firestore.indexes.json`).

**Cause — a different failure mode from the last two.** `useDealForLead` reads
`closedDeals/{leadId}` as a single document, so the list-proof rule does not
apply. The problem is that **on a `get` of a document that does not exist,
`resource` is null**, so `resource.data.userId` errors, and Firestore reports an
errored condition to the client as `permission-denied` rather than as an empty
snapshot. Every employee opening the Deal Entry tab on a lead that has not been
closed hit it. Admins never did — `isAdmin()` short-circuits first.

`read` is now split into `get` (allows the null-resource case) and `list`
(unchanged, and provable because `useMyDeals` carries `where('userId','==',uid)`).
Allowing the missing document discloses nothing: the client can already see the
lead is not closed.

**Rules are now tested.** Three bugs of this family have shipped, and none of
them is catchable by typecheck, lint, unit tests or clicking around — the rules
only execute inside Firestore. `scripts/rules.test.mjs` runs 26 assertions
against the emulator via `npm run test:rules`, covering both failure modes and
the cross-employee boundaries:

- the unscoped notification query fails; the `targetUid`-scoped one succeeds
- an employee cannot sweep `targetRole == 'employee'` (the leak closed earlier)
- a missing deal returns an **empty snapshot**, not a denial
- an employee cannot read a colleague's deal, lead, attendance or KPI counters
- the unscoped lead and ledger lists fail; the scoped ones succeed
- attendance, leads and deals reject every client write

The suite was checked against the *old* rule to confirm it has teeth: reverting
the `closedDeals` change fails exactly one test — "a lead with no deal returns
an empty snapshot for its owner" — and nothing else.

`test:rules` is separate from `npm run check` because it needs Java and the
Firebase CLI. `firebase-tools` is deliberately **not** a devDependency (it pulls
~460 packages and the CLI is already installed for deploys);
`@firebase/rules-unit-testing` is.

**Audit done at the same time:** every client query was checked against its rule.
All the admin-only reads (`useFinancials`, `useEmployees`, `useTeamKpi`,
accounts, campaigns, expenses) are gated by an `isAdmin` flag at the call site,
and the employee-scoped ones (`useLeads`, `useMyDeals`, `useAttendance`,
`useKpi`) all carry the constraint their rule requires. `closedDeals` was the
only remaining mismatch.

- **Validation**: `test:rules` 26/26 against the emulator, `typecheck` 0 errors,
  `test` 118/118, `eslint src` unchanged at 7 pre-existing errors.
