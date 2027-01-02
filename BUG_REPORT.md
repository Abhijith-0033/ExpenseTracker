# Gastos (`ExpenseTracker`) — Full-App QA Bug Report

**Date:** 2027-01-02  
**Target Tested:** `https://gastos-rwf.pages.dev` *(live deployment from `2026-12-25`)*  
**Current Repo Head:** `2eb16f4` *(built locally in `dist/`, awaiting Cloudflare redeploy)*  
**Coverage:** Full sweep across all 28+ core & feature routes (signed-in session; zero user data modified or deleted).

---

## Summary

| Severity | Open in `main` | Already Fixed in `2eb16f4` | Total |
|---|---:|---:|---:|
| **Critical** | 1 | 0 | **1** |
| **High** | 3 | 1 | **4** |
| **Medium** | 5 | 0 | **5** |
| **Low / Polish** | 4 | 0 | **4** |
| **Total** | **13** | **1** | **14** |

---

## CRITICAL

### BUG-01: OPFS SQLite initialization crash on reload silently renders blank/zeroed Dashboard
- **Route:** `/` (App startup / reload)
- **Steps to Reproduce:** Perform a full-page reload or rapid direct URL navigation on web.
- **Observed:**
  - `NoModificationAllowedError: Failed to execute 'createSyncAccessHandle' on 'FileSystemFileHandle': Access Handles cannot be created if there is another open Access Handle or Writable stream associated with the same file.`
  - `Error: Invalid VFS state` across `AppContext`, `getOnboardingState`, and satisfaction score.
  - Dashboard silently displays `Good Afternoon`, `ME`, `0 Accounts Connected`, `Inflow ₹0`, `Outflow ₹0` with **no error banner or retry button**.
- **Expected:** Serialize/release OPFS handles across reloads and show an error banner + retry action instead of fake zeroed data.
- **Status:** **OPEN**

---

## HIGH

### BUG-02: Add Transfer keypad covers Date, From Account, To Account, and Note pills
- **Route:** `/add-transfer`
- **Steps to Reproduce:** Open `/add-transfer` on a standard mobile-width viewport.
- **Observed:** The bottom keypad sheet overlaps and hides the pill row (`Today`, `Cash`, `Bank`, `Note`), and no Swap button is visible above the fold.
- **Expected:** Pill row and Swap button remain visible and tappable above the keypad sheet.
- **Status:** **OPEN**

### BUG-03: Floating bottom tab bar overlaps Add Expense keypad / `Save` button
- **Route:** `/add`
- **Steps to Reproduce:** Open `/add` on a standard mobile viewport.
- **Observed:** The floating bottom tab bar (`+`) overlaps the bottom row of the keypad / `Save` button.
- **Expected:** Hide the floating bottom tab bar on transaction entry screens (`/add`, `/add-income`, `/add-transfer`) or adjust bottom padding dynamically.
- **Status:** **OPEN**

### BUG-04: Custom Date picker silently fails on web
- **Route:** `/add` (shared `DatePickerSheet`)
- **Steps to Reproduce:** Open Date pill → tap `Custom Date`.
- **Observed:** No picker opens; logs `DateTimePicker is not supported on: web`.
- **Expected:** Works consistently on web, iOS, and Android.
- **Status:** **FIXED in `2eb16f4`** *(replaced native popup with inline calendar in [DatePickerSheet.tsx](file:///e:/Expense%20tracker/components/transaction/sheets/DatePickerSheet.tsx); redeploy `dist/` to Cloudflare to go live).*

### BUG-05: 30-Day Cash Flow chart generates 33+ negative Y-axis ticks
- **Route:** `/cash-flow`
- **Steps to Reproduce:** Visit `/cash-flow` when an account balance is negative (`-₹1,000`).
- **Observed:** Y-axis computes `stepValue = 33.3` from `maxValue = 100` down to `-1100.0`, producing dozens of labels and stretching the chart vertically.
- **Expected:** Compute Y-axis step across `[minValue, maxValue]` (4–5 evenly spaced ticks).
- **Status:** **OPEN**

---

## MEDIUM

### BUG-06: `Notifications.getAllScheduledNotificationsAsync` crashes on web on nearly every route
- **Route:** Global (fires on mount/navigation across almost all screens)
- **Observed:** `❌ Error rescheduling notifications: The method or property Notifications.getAllScheduledNotificationsAsync is not available on web` (fires twice per navigation).
- **Expected:** Guard native notification scheduling calls with `if (Platform.OS === 'web') return;`.
- **Status:** **OPEN**

### BUG-07: Uncaught `NetworkError` promise rejection on Analytics and Budgets
- **Route:** `/analytics`, `/budgets`
- **Observed:** `Uncaught (in promise) NetworkError: A network error occurred.`
- **Expected:** Catch rejected promises and show a graceful offline/retry state.
- **Status:** **OPEN**

### BUG-08: Duplicate Debt Tracker routes with divergent UIs
- **Route:** `/debts` vs `/debt-tracker`
- **Observed:** Two separate Debt Tracker screens with different labels/layouts (`You Owe (Debts)` / `Owed To You` vs `I Owe` / `Owed to Me` / `Borrowed` / `Lent` / `Completed`).
- **Expected:** Consolidate into a single canonical route (or redirect the legacy one).
- **Status:** **OPEN**

### BUG-09: DM Sans `.ttf` web font decoding fails on Cloudflare Pages
- **Route:** Global (initial load)
- **Observed:** `Failed to decode downloaded font: ...DMSans_*.ttf` + `OTS parsing error: invalid sfntVersion: 1008813135` (likely returning HTML/404 instead of the `.ttf` file).
- **Expected:** Serve valid font assets (check Cloudflare Pages asset path / `_headers` or load via web CSS).
- **Status:** **OPEN**

### BUG-10: Transient `Today's total spend: ₹0` when opening Add Expense via `+` tab modal
- **Route:** `/add`
- **Observed:** Displays `₹0` briefly despite a `₹1,000` expense from `02 Jan`; reloading `/add` directly shows `₹1,000`.
- **Expected:** `RunningTotal` refreshes whenever `dataVersion` changes or the screen gains focus.
- **Status:** **OPEN**

---

## LOW / POLISH

### BUG-11: Wrong disclaimer copy on Salary Hub
- **Route:** `/salary-hub`
- **Observed:** Displays the AMFI/Investments disclaimer (*"For tracking only, not investment advice. Prices are as entered or from public AMFI data..."*).
- **Expected:** Remove the AMFI/investments disclaimer from Salary Hub.
- **Status:** **OPEN**

### BUG-12: Edit Transaction keypad uses `/` and `*` and lacks a visible back arrow
- **Route:** `/edit-transaction?id=1`
- **Observed:** Uses `/` and `*` instead of `÷` and `×`; no visible back arrow button; bottom of keypad sits below the fold on mobile height.
- **Expected:** Match operator symbols with Add Expense/Income/Transfer and include a back button.
- **Status:** **OPEN**

### BUG-13: Analytics trend chart label slightly overlaps point dot
- **Route:** `/analytics`
- **Observed:** `₹1,000` label slightly overlaps the plotted red dot on Monthly Expense Trends.
- **Status:** **OPEN**

### BUG-14: Cloud Sync Settings exposes raw Supabase hostname
- **Route:** `/cloud-sync-settings`
- **Observed:** Displays raw backend hostname (`jolaropedsdrzxqpmswz.supabase.co`).
- **Expected:** Show a friendly label (e.g. `"Gastos Cloud"`).
- **Status:** **OPEN**

---

## Routes Passed Cleanly (Layout, Rendering & Core Math)
- `/add-transfer` *(keypad `50+25 → 75`, same-account filtering)*
- `/transaction-detail?id=1`
- `/edit-transaction?id=1` *(prefill + math `1000+50 → 1050`)*
- `/manage-accounts`, `/manage-categories`, `/manage-income-sources`
- `/budgets`, `/savings-goals`, `/books`, `/bill-splitter`
- `/debts`, `/debt-tracker`, `/emi-tracker`, `/chit-funds`, `/sinking-funds`
- `/scheduled-expenses`, `/upcoming-bills`, `/tax-planner`, `/salary-hub`, `/investments`, `/reports`, `/future-calendar`
- `/theme-settings`, `/widget-settings`, `/cloud-sync-settings`, `/notification-settings`, `/quick-guide`, `/security/app-lock-settings`
