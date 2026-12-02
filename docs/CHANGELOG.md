# Changelog

All notable changes to the **Meyker Financial Tracker** project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.5.1] - 2026-12-02

### ♻️ Changed & Removed (Cleanup & Internal Refactoring)
- **Removed Unused Code**:
  - Removed unused `src/components/ui/badge.tsx` UI primitive.
  - Removed legacy pre-Zustand modal and form compatibility wrappers from `useDashboard.ts` and simplified `src/routes/index.tsx` to read `useModalStore` directly.
- **Eliminated Duplicate Code**:
  - Unified IDR currency formatting across `telegramParser.ts` and `aiAdvisor.ts` to use `formatCurrency` from `src/lib/utils.ts`.
  - Extracted shared Gemini API key resolution and model fallback list into `src/lib/geminiClient.ts` for `geminiOcr.ts` and `aiAdvisor.ts`.
  - Extracted `readLocalStorage` and `writeLocalStorage` helpers in `useFinanceStore.ts`.

---

## [0.5.0] - 2026-12-02

### 🎉 Added (Phase 5: Telegram Automation, Granular Tagging & AI Financial Advisor)
- **Telegram Bot Automation Engine**:
  - Migrate from WhatsApp/Twilio to Telegram Bot API using `grammY`.
  - Deep-link account pairing (`https://t.me/MeykerBot?start=bind_<token>`).
  - Natural language text parsing for instant expense/income entries with tag support.
  - Receipt image scanning via Google Gemini Vision OCR with interactive inline keyboard confirmation.
  - Command center: `/saldo`, `/budget`, `/rekap`, `/batal`, and `/advisor`.
- **Transaction Tags & Granular Labels (`#tag`)**:
  - Add `tags: text[]` column with GIN index on PostgreSQL `transactions` table.
  - Smart tag input with autocomplete based on past transaction history in `AddTransactionModal`.
  - Tag badge display in transaction list table and multi-tag filtering in dashboard.
- **On-Demand AI Spending Advisor & Cashflow Forecast**:
  - Data synthesis engine analyzing 30–90 days of transactions, category budgets, and recurring rules.
  - Google Gemini structured JSON analysis producing Health Score, anomaly detection, budget tips, and 30-day cashflow forecast.
  - Web dashboard "AI Financial Advisor" interactive widget and Telegram `/advisor` command.

---

## [0.4.0] - 2026-11-24

### 🎉 Added (Phase 4: State Architecture, Performance & UX)
- **Interactive Demo Mode Showcase (`/demo`)**:
  - Instant live preview mode available on login and dashboard with pre-populated sample transactions, visual metrics, categories, budgets, and savings goals without requiring Supabase credentials.
- **Consolidated Dashboard Toolbar UX**:
  - Refactored 10 scattered multi-color action buttons into unified Radix Popover menus (`Data & Sync` and `More`) with sleek dark aesthetic and clean hierarchy.
- **Zustand State Architecture Migration**:
  - Transition from monolithic `useDashboard.ts` hook (~1,100 lines) to modular, domain-specific Zustand stores.
- **Form State Stores (`src/stores/forms/`)**:
  - `useTransactionFormStore`: Isolate form draft states (amount, category, payment method, date, note) to prevent full dashboard re-renders on every keystroke.
  - `useCategoryFormStore`: Dedicated store for custom category creation state.
- **Unified Modal Store (`useModalStore.ts`)**:
  - Consolidate 10 separate boolean visibility flags and 12 drilled callbacks into a single active modal state manager (`openModal`, `closeModal`).
- **Domain Store Decomposition**:
  - `useAuthStore`: Handle user session, profile metadata, demo mode, and OAuth popup messaging.
  - `useFilterStore`: Manage dashboard date ranges, search queries, and category/type filters.
  - `useFinanceStore`: Manage core entities (transactions, categories, budgets, savings goals, recurring rules) and Supabase CRUD operations.

---

## [0.3.0] - 2026-08-20

### 🎉 Added (Phase 3: Imports, Reports, Budgets & Savings Goals)
- **Recurring Transactions & Subscriptions**:
  - Setup automated recurring income and expense rules with custom frequencies (`DAILY`, `WEEKLY`, `MONTHLY`, `YEARLY`) (`RecurringTransactionModal.tsx`).
  - Active subscription card overview with status toggling (activate/pause), edit action, and deletion (`RecurringTransactionCard.tsx`).
  - Automated due-date engine that auto-logs entries into transaction history on due dates and advances rule next due date (`recurringUtils.ts`, `useDashboard.ts`).
  - Reusable `DatePicker` component built with Radix `Popover` & `Calendar` for accessible single-date selection (`date-picker.tsx`).
  - Official Radix `Dialog` modal integration supporting ESC key and backdrop click-to-close (`dialog.tsx`).
  - Form control upgrades to `shadcn/ui` `Tabs`, `Select`, `Input`, and `Button` components across dashboard modals.
- **Category Spending Budgets**:
  - Monthly target spending caps configuration per expense category (`CategoryBudgetModal.tsx`).
  - Dynamic visual progress bars on the web dashboard with color-coded health indicators: Emerald (<75%), Amber (75%–99%), and Rose alert badges (≥100%) (`CategoryBudgetCard.tsx`, `calculateCategoryBudgets`).
- **Savings Goals Tracker**:
  - Create personal savings goals with target amounts, current deposits, custom accent colors, and target dates (`SavingsGoalModal.tsx`, `SavingsGoalsCard.tsx`).
  - Quick deposit modal to contribute funds directly toward any active savings goal (`calculateSavingsGoalProgress`).
- **Monthly PDF Statement Generator**:
  - Export branded, professional PDF financial statements and tax summaries using `jspdf` and `jspdf-autotable` (`exportToPdf`).
  - Branded header banner, period metadata tag, and styled KPI Summary Cards (Net Balance, Total Income, Total Expenses).
  - Categorized Expense Breakdown Table with percentage share calculation and itemized Transaction History Table with color-coded type tags (`INCOME` / `EXPENSE`).
  - Dynamic page numbering (`Page X of Y`) and automatic multi-page overflow layout handling.
- **Bank Statement & CSV/Excel Import Engine**:
  - Bulk import support for CSV and Excel (`.xlsx`) bank statements (`BankStatementImportModal.tsx`).
  - Auto-detection preset mapping for major Indonesian banks (BCA, Mandiri, BRI, CIMB Niaga) as well as Generic CSV formats (`detectBankFormat`).
  - Interactive column mapping preview with manual field selector fallback (`mapRowsToTransactions`).
  - Intelligent category keyword auto-matching based on transaction description/note or row category hints (`matchCategoryForTransaction`).
  - One-click sample import template generator for CSV and Excel formats (`downloadImportTemplateCSV`, `downloadImportTemplateXLSX`).
- **Vitest Unit Test Coverage**:
  - Comprehensive unit test suite covering category budgets, savings goals, PDF generation, export modal triggers, bank statement parser, format detection, and import modal UI.

---

## [0.2.1] - 2026-08-19

### ⚙️ Fixed & Improved
- **OCR Vision Resilience & Model Cascade**:
  - Added `gemini-1.5-flash-8b` to Gemini Vision model fallback sequence to bypass 15 RPM rate limits.
  - Safe Node `worker_threads` exception handling for Tesseract.js to prevent server crashes.
  - Formatted WhatsApp fallback notices guiding users to text transaction format (`"50k lunch #food"`).
- **Project Documentation Reorganization**:
  - Organized project spec files (`PRD.md`, `BACKLOG.md`, `CHANGELOG.md`) into dedicated `docs/` directory.
  - Added Phase 2 operational notes and Phase 3 requirements (direct web receipt upload, custom date pickers, shadcn/ui components) to `docs/BACKLOG.md`.

---

## [0.2.0] - 2026-08-19

### 🎉 Added (Phase 2: WhatsApp & AI Vision OCR)
- **WhatsApp Webhook Gateway & Adapter**:
  - Webhook handlers for Twilio (dev/sandbox TwiML XML) and Qiscus (IDR production JSON).
  - E.164 phone number normalization (`+628...`, `628...`, `08...`) and user profile lookup.
  - Automated WhatsApp confirmation response formatting (`formatTransactionConfirmationReply`).
- **Google Gemini Flash Vision AI OCR**:
  - Receipt image and bank transfer screenshot parsing using `@google/genai` with model fallback cascade (`gemini-2.0-flash`, `gemini-1.5-flash`, `gemini-1.5-pro`).
  - Google Cloud Vision API & offline Tesseract.js fallbacks for rate-limit resilience.
- **Natural Language WhatsApp Text Parser**:
  - Intelligent parsing of shorthand currency values (`50k`, `1.5m`, `50rb`), hashtags (`#food`), income/expense classification, and payment method mapping.
- **Popup OAuth Modal & Database Fetch Fallbacks**:
  - Refined Google OAuth popup window session exchange with `postMessage` cross-frame notification.
  - Automatic DB query fallbacks and explicit developer error logging for Supabase category joins.
- **WhatsApp Account Settings UI**:
  - Account WhatsApp phone number configuration modal (`WhatsAppSettingsModal.tsx`).
- **Extended Test Suite**:
  - Added unit test suites covering OCR vision fallbacks, WhatsApp NL parser, and webhook handler (53 passing unit tests across 15 test files).

---

## [0.1.0] - 2026-07-29

### 🎉 Added (Phase 1: Core Web MVP)
- **User Authentication**:
  - Supabase Auth integration supporting Email/Password and Google OAuth sign-in (`/login` and `/auth` routes).
  - Session persistence and auto-closing callback handler for OAuth popups.
- **Category Management**:
  - Pre-seeded default categories (Food, Housing, Salary, Transport, Utilities, Entertainment, Investment, Health, Miscellaneous).
  - Custom category creation with color picker hex badges and icon indicators.
- **Manual Transaction Logging**:
  - Income and Expense record creation supporting Amount, Category, Date, Payment Method (`CASH`, `BANK_TRANSFER`, `CREDIT_CARD`, `E_WALLET`), and Memo note.
- **Financial Dashboard & Visualizations**:
  - 3 Summary Stat KPI Cards (Total Balance, Total Income, Total Expenses).
  - Category Spending Breakdown Donut Chart powered by Recharts.
  - 6-Month Spending & Income Trend Bar Chart powered by Recharts.
- **Transaction Table & Multi-Criteria Filtering**:
  - Instant keyword search across notes and category names.
  - Month filter (`YYYY-MM`), Category filter, and Transaction Type filter (`ALL`, `INCOME`, `EXPENSE`).
  - Delete transaction entry capability with instant UI update.
- **Client-Side Data Export Engine**:
  - Excel (`.xlsx`) export using **ExcelJS** with custom headers, cell styling, and total formulas.
  - Clean CSV export for spreadsheet tools and raw data analysis.
- **Modular Code Architecture**:
  - Refactored `src/routes/index.tsx` from 1,084 lines down to ~128 lines.
  - Extracted pure calculation utility module `src/lib/dashboardUtils.ts`.
  - Extracted custom state hook `src/hooks/useDashboard.ts`.
  - Extracted single-responsibility UI widgets into `src/components/dashboard/`.
- **Comprehensive Vitest Test Suite**:
  - Added unit test suite covering calculation utilities, export engine, Supabase auth integration, UI components, and router entries (41 passing unit tests across 12 test files).
