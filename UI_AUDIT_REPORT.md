# Gastos (`ExpenseTracker`) — Codebase-Wide UI/UX & Accessibility Audit Report

**Phase 1 Deliverable**  
**Date:** 2027-01-02  
**Scope:** 200 frontend UI files across `app/` and `components/`, plus `constants/Theme.ts` and `theme/commonStyles.ts`.  
**Standards Referenced:**
- WCAG 2.1 / 2.2 Level AA (4.5:1 normal text contrast, 3:1 large text/UI contrast, ≥44×44pt / 48×48dp tap targets, accessible names & roles)
- The A11Y Project Checklist
- WebAIM Contrast Checker formula (relative luminance)
- Nielsen's 10 Usability Heuristics
- Material Design 3 (M3) spacing (4px/8px grid), shape, typography, and component tokens

---

## Executive Summary

| Metric | Count | Status |
|---|---|---|
| Files scanned | **200** | — |
| Hardcoded hex colors (`#...`) | **857** across **127** files | **Critical Drift** |
| Off-grid spacing values (not divisible by 4) | **995** across **148** files | **Critical Drift** |
| Off-grid border radii (not divisible by 4) | **197** | **High Drift** |
| Unique `fontSize` values | **27** (`7px` → `72px`) | **High Drift** |
| Interactive touchables (`TouchableOpacity` / `Pressable`) | **780** | — |
| `accessibilityLabel` occurrences | **1** (**0.1% coverage**) | **Critical WCAG Fail** |
| `accessibilityRole` occurrences | **1** (**0.1% coverage**) | **Critical WCAG Fail** |
| Files with ≥5 touchables and 0 a11y labels | **67** | **Critical WCAG Fail** |
| Button/icon styles with dimension `< 44px` | **71** (down to `26×26px`) | **High WCAG Fail** |
| Native `Alert.alert(...)` calls | **232** | **Heuristic Gap** |
| Raw `<TextInput>` elements | **124** | **Component Gap** |

---

## 1. Visual Inconsistencies ("UI Drift")

### 1.1 Hardcoded Hex Colors (857 across 127 files)
Most screens bypass `ThemeContext` / `Colors` and inline raw hex strings (breaking dark mode and creating inconsistent palettes).

**Top 10 offenders:**
1. `app/(tabs)/index.tsx` — **83**
2. `app/auth.tsx` — **48**
3. `app/cloud-sync-settings.tsx` — **47**
4. `app/(tabs)/settings.tsx` — **43**
5. `app/quick-guide.tsx` — **30**
6. `app/books/index.tsx` — **24**
7. `components/OnboardingTour.tsx` — **24**
8. `app/investments/index.tsx` — **22**
9. `app/change-password.tsx` — **21**
10. `components/web/InstallAppPrompt.tsx` — **20**

### 1.2 Off-Grid Spacing (995 values across 148 files)
Frequent non-4px values (`padding: 10`, `marginBottom: 14`, `paddingHorizontal: 18`, `gap: 6`, `padding: 15`).

**Top 10 offenders:**
1. `app/(tabs)/index.tsx` — **73**
2. `app/salary-hub/index.tsx` — **30**
3. `app/scheduled-expenses/index.tsx` — **26**
4. `app/widget-settings.tsx` — **26**
5. `components/debt/RepaymentModal.tsx` — **25**
6. `app/investments/index.tsx` — **24**
7. `app/investments/[id].tsx` — **23**
8. `components/transaction/TransactionForm.tsx` — **20**
9. `app/salary-hub/rules.tsx` — **18**
10. `app/cloud-sync-settings.tsx` — **17**

### 1.3 Inconsistent Typography & Border Radii
- **27 distinct `fontSize` values** in use: `7, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 20, 22, 24, 26, 28, 30, 32, 36, 38, 40, 44, 48, 52, 56, 64, 72`.
  - Sizes below `11px` (`7px`, `9px`, `10px`) fail readability best practices on mobile displays.
- **197 off-grid border radii** (mixing `6`, `10`, `14`, `18`, `22`, `26`, `30` instead of standardized `8 / 12 / 16 / 24 / full`).

### 1.4 Duplicate / Conflicting Base Components
- **Cards:** `components/ui/Card.tsx` vs `components/shared/AppCard.tsx` vs `commonStyles.card`.
- **Buttons:** `components/ui/Button.tsx` vs `commonStyles.primaryButton` vs ad-hoc `TouchableOpacity`/`Pressable` wrappers.
- **Confirmation Modals:** `components/ConfirmActionSheet.tsx` vs `components/shared/ConfirmSheet.tsx` vs 232 `Alert.alert(...)` calls.
- **Inputs:** No centralized accessible `<Input>` component (124 raw `<TextInput>` instances with inconsistent heights, borders, focus rings, and error text).

---

## 2. Accessibility Violations (WCAG 2.1 / 2.2 AA)

### 2.1 Color Contrast Failures (Exact WebAIM Ratios)
| Token Pair | Contrast Ratio | AA Normal (≥4.5:1) | AA Large (≥3.0:1) |
|---|---|---|---|
| `gray[400]` (`#A3A3A0`) on `#FFFFFF` | **2.53:1** | FAIL | FAIL |
| `gray[400]` (`#A3A3A0`) on `gray[50]` (`#FAFAF8`) | **2.42:1** | FAIL | FAIL |
| `primary[500]` (`#E8917A`) on `#FFFFFF` | **2.40:1** | FAIL | FAIL |
| `#FFFFFF` on `primary[500]` (`#E8917A`) | **2.40:1** | FAIL | FAIL |
| `#FFFFFF` on `primary[600]` (`#D66A4E`) | **3.48:1** | FAIL | PASS |
| `SemanticColors.expense` (`#F04438`) on `#FFFFFF` | **3.76:1** | FAIL | PASS |
| `SemanticColors.income` (`#12B76A`) on `#FFFFFF` | **2.62:1** | FAIL | FAIL |
| `SemanticColors.transfer` (`#0BA5EC`) on `#FFFFFF` | **2.76:1** | FAIL | FAIL |
| `gray[500]` (`#737370`) on `#FFFFFF` | **4.76:1** | PASS | PASS |
| `gray[600]` (`#52524F`) on `#FFFFFF` | **7.84:1** | PASS | PASS |
| `#FFFFFF` on `primary[700]` (`#B04E35`) | **5.27:1** | PASS | PASS |
| `danger[700]` (`#8F2626`) on `danger[50]` (`#FDF1F1`) | **7.69:1** | PASS | PASS |
| `success[700]` (`#265E3F`) on `success[50]` (`#EBF7F0`) | **6.93:1** | PASS | PASS |
| `warning[700]` (`#7D5117`) on `warning[50]` (`#FDF8EC`) | **6.47:1** | PASS | PASS |

### 2.2 Screen-Reader Accessibility (0.1% Coverage)
- Out of **780** interactive elements across `app/` and `components/`, only **1** specifies `accessibilityLabel` and **1** specifies `accessibilityRole`.
- **67 files** contain ≥5 touchable controls with zero accessibility labels.
- Worst offenders: `app/(tabs)/index.tsx` (21), `app/cloud-sync-settings.tsx` (18), `app/investments/[id].tsx` (18), `app/books/index.tsx` (16), `app/bill-splitter/add-group-expense.tsx` (15), `app/bill-splitter/group-details.tsx` (14), `app/scheduled-expenses/index.tsx` (14).

### 2.3 Tap Target Size Violations (< 44×44pt / 48×48dp)
- **71** button/icon container styles specify `width` or `height` below `44px`.
- Representative examples:
  - `app/bill-splitter/add-group-expense.tsx:1018` (`26×26px`)
  - `app/(tabs)/index.tsx:1647` (`36×26px`)
  - `app/(tabs)/index.tsx:1491` (`30×30px`)
  - `app/(tabs)/calendar.tsx:275` (`36×36px`)
  - `app/add-transfer.tsx:258`, `app/categories/review-buckets.tsx:49`, `app/chit-funds/add.tsx:297` (`40×40px`)

### 2.4 Forms & Inputs (124 `<TextInput>` Elements)
- No shared `<Input>` component enforcing visible labels, accessible error associations (`accessibilityHint` / `accessibilityLiveRegion`), consistent focus ring states, and minimum `48dp` height.

---

## 3. Usability Gaps (Nielsen's 10 Heuristics)

1. **Visibility of System Status (H1):** Inconsistent loading indicators (some screens use `ActivityIndicator`, some `SkeletonBox`, some render blank frames while SQLite loads).
2. **Consistency & Standards (H4):** **232** `Alert.alert()` calls mixed with two separate sheet components (`ConfirmActionSheet`, `ConfirmSheet`), conflicting card wrappers (`Card` vs `AppCard`), and inconsistent back-button headers.
3. **Error Prevention (H5) & Confirmation:** Destructive actions across feature screens rely on inconsistent native alerts or custom modals; standardizing on one themed `Modal` / `ConfirmSheet` with clear destructive vs. neutral CTAs prevents accidental data loss.
4. **Recognition Rather Than Recall (H6):** Primary vs. secondary CTA hierarchy is blurred on screens where multiple filled coral buttons compete with text links.
5. **Aesthetic & Minimalist Design (H8):** Off-grid spacing and 27 font sizes create visual noise and break scannability across financial dashboards.
6. **Help Users Recognize, Diagnose, and Recover from Errors (H9):** Many forms lack unified inline error messaging and retryable `EmptyState` / `ErrorBanner` fallbacks.

---

## 4. Phase 2 — Single Source of Truth Plan (Implemented Next)
1. **WCAG AA Design Tokens:** Create [theme/tokens.ts](file:///e:/Expense%20tracker/theme/tokens.ts) defining AA-compliant Light & Dark semantic color tokens (all text-on-surface pairs ≥4.5:1), M3-aligned typography scale (no sub-11px body/label text), strict 4px/8px spacing scale, radius scale, elevation tokens, and `minTouchTarget = 48`.
2. **Core Reusable Base Components (`components/design-system/`):**
   - `Button` (primary / secondary / outline / ghost / destructive, ≥48dp, loading state, `accessibilityRole="button"`)
   - `Input` (visible label, focus ring, helper/error text, ≥48dp, accessible props)
   - `Card` (default / elevated / outlined / tinted variants, strict grid padding)
   - `Modal` (accessible backdrop, title/description, standardized header/footer actions)
   - `Badge` (neutral / primary / success / warning / danger, AA-compliant contrast pairs)
   - `EmptyState` (icon, title, message, optional primary/secondary CTA)
   - `LoadingState` (accessible spinner + optional message / inline mode)
   - Barrel export at `components/design-system/index.ts`

> **Phase 3 (Screen-by-Screen Refactoring)** will begin **only after your approval** of Phase 1 & Phase 2.
