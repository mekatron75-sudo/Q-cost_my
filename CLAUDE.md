# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project overview

**Q-cost (품질비용) 관리 SaaS** — a Next.js app where importing a quality-cost Excel workbook auto-generates a
performance dashboard. Phase 1 scope is **sales/revenue (영업·매출) only**; other departments (개발/생산/품질/구매/자재/설비)
show as "대기(pending)" placeholders in the sidebar.

Working directory for the app is `kpimanagement/` (this is a subdirectory of the repo root `/c/08_qcost`).

## Document priority (highest wins on conflict)

1. `DB구성.md` (★ highest — do not change the schema without user approval)
2. `API명세.md`
3. `04_화면정의서.md` / `03_wireframe정의서.md` / `05_디자인규칙.md`
4. `08_각기능별_기술문서.md` / `09_앱파일구성.md`
5. `02_기획화면_v3.html` and the `02a`–`02e` planning HTML mockups (visual reference only — never port code/data from them)

Numbered docs `10_CLAUDE.md`, `14_CLAUDE.md`, `15_SUBCLAUDE.md`, `16_AGENTS.md`, `18_FinalInstruction.md`,
`19_BuildPlan_qcost.md` are earlier planning drafts superseded by this file and `17_README_Setup.md`.

## Commands

All commands run from `kpimanagement/`.

```bash
npm run dev              # start dev server on :40000
npm run build             # production build
npm test                  # vitest run (unit tests, tests/*.test.ts)
npm run test:watch        # vitest watch mode
npx vitest run tests/formulas.test.ts   # run a single test file
npm run db:migrate        # prisma migrate dev
npm run db:seed           # seed standard 34 Q-cost codes (no dummy data)
npm run db:studio         # prisma studio
```

**Never run more than one `next dev` instance against this folder** — `.next` collisions cause `ChunkLoadError`.
If verifying with a second server (e.g. `NEXTAUTH_URL=http://localhost:3111 next dev -p 3111` for
`scripts/verify-*.mjs`), shut it down afterward.

Initial admin bootstrap (one-time, refuses if an active ADMIN already exists):
```bash
BOOTSTRAP_ADMIN_EMAIL=... BOOTSTRAP_ADMIN_PASSWORD='<12+ chars>' BOOTSTRAP_ADMIN_NAME='...' \
  node --env-file=.env scripts/bootstrap-admin.mjs   # add --dry-run to check without creating
```

Functional/auth verification scripts (require a running dev server + real login sessions via
`scripts/_authHelper.mjs`; test accounts are cleaned up in `finally`):
`scripts/verify-functional.mjs` (business features), `scripts/verify-phase11a/b/c.mjs` (auth/user/RBAC/tenant).

See `17_README_Setup.md` for full environment setup (`.env` from `.env.example`, Postgres, NEXTAUTH_SECRET) and
the error-symptom troubleshooting table.

## Architecture

**Stack**: Next.js 15 (App Router) + React 19, Prisma 6 + PostgreSQL, NextAuth (Credentials + bcrypt), Zod,
Tailwind 4, Chart.js, SheetJS (`xlsx`) for import/export. Tests: Vitest, `tests/*.test.ts` (node environment,
`@` aliases to repo root). `_legacy/` is a superseded pre-rewrite tree — excluded from tests and not maintained.

**Route groups**: `app/(auth)` (login, change-password, no sidebar) and `app/(main)` (all authenticated screens:
home, cost, sales, dept, paf, trend, report, rate, code, org, user, close), each backed by `app/api/<resource>/route.ts`
(+ `[id]/route.ts`, `import/route.ts`, `export/route.ts` where relevant) and a matching `components/<domain>/*Screen.tsx`.

**Layered request flow** — every protected route follows this chain; new routes should match it:
1. `lib/session.ts` → `getSession()` reads the real NextAuth session, re-fetches the authoritative user row from
   the DB on every request (so role/active/dept changes apply immediately), and throws 401 if unauthenticated.
2. `requireRole(session, min)` — checks `mustChangePassword` first (403 `PASSWORD_CHANGE_REQUIRED`, except
   `/api/auth/*` and `/api/users/me/password`), then role rank (`ADMIN > MANAGER > EDITOR > VIEWER`).
3. `lib/db/tenant.ts` — `assertMonthOpen` (423 if the target `(plantId, yearMonth)` is closed),
   `assertDeptWritable` (EDITOR may only write their own `deptId`), `assertPlantInOrg`/`assertDeptInOrg`
   (cross-tenant ids come back 404, never revealing existence), `audit()` (writes `AuditLog` inside the same
   transaction as the mutating write).
4. Handlers are wrapped in `lib/http.ts`'s `handle()`, which maps thrown `HttpError`/`ZodError` to the standard
   envelope `{ ok, data | error: { code, message, fields } }` — never assemble `NextResponse.json` by hand in a route.

Every query and mutation must be scoped by `orgId` (multi-tenant, `companyId`/`orgId` is fixed to one org today but
all code must behave as if there were more). `lib/errors.ts` defines the closed set of `ErrorCode`s / HTTP statuses
(`VALIDATION` 400, `UNAUTHORIZED` 401, `FORBIDDEN`/`PASSWORD_CHANGE_REQUIRED` 403, `NOT_FOUND` 404, `CONFLICT` 409,
`MONTH_LOCKED` 423, `IMPORT_REJECTED` 422, `INTERNAL` 500) — don't invent new codes/statuses outside this table.

**Data model** (`prisma/schema.prisma`, 11 tables): `Organization` → `Plant`/`Department`/`User`/`QcostCode` →
`CostEntry` (the core ledger, one row per Excel line, `B~S` columns 1:1) / `MonthlySales` / `AnnualTarget` /
`RateItem` (confidential rate table) / `MonthClose` (lock per plant+month) / `AuditLog`.
**Computed values are never persisted**: labor cost (`hours × headcount × rate`), row/category totals, cumulative
sums, and KPI ratios are always derived at GET time by `lib/calc/formulas.ts` (the one and only calculation engine —
pure functions, no DB/Next imports, amounts in 천원/thousand-KRW) and `lib/calc/agg.ts`. Never duplicate a formula
elsewhere or cache a computed number in a column.

**Excel import/export**: `lib/excel.ts` is the sole v7-format parser (pure, no DB access) — 6 department sheets →
`CostEntry`, `매출_입력` sheet → `MonthlySales`, `체계` sheet → `QcostCode` reference. It derives `yearMonth` from
the occurrence date, rejects rows whose category (col E) disagrees with the code's category, skips blank template
rows, and verifies (never trusts) any computed columns in the sheet. `app/api/*/import/route.ts` resolves
dept/code names to DB ids via `lib/import/costImport.ts`, then makes re-import idempotent by **deleting all
existing `CostEntry` rows for `(orgId, plantId, yearMonth)` and recreating them** inside one transaction (not a
per-row upsert) — see `app/api/cost-entries/import/route.ts`. `app/api/*/export/route.ts` streams from
`lib/export/*.ts` + `lib/export/stream.ts`.

**RBAC specifics** beyond the role hierarchy: `RateItem` (rates) is confidential — MANAGER+ can read, only ADMIN
can write, EDITOR can read only the `lookup` values needed for entry. EDITOR write access to `CostEntry` is
restricted to their own `deptId` (403 otherwise). There is no self-signup — accounts are created by ADMIN via the
`user` screen, which shows a one-time temporary password; `mustChangePassword` forces `/change-password` before
any other protected route works.

## Conventions

- Every `lib/**` and route file carries a ~6-line header comment: role, what it connects to (API/DB/screen),
  ✅ do / ⛔ don't, and last-change note. Follow this pattern in new files.
- Reuse the shared components in `components/common/` and `components/frame/` (ActionBar, DataTable-style tables,
  ImportZone/ImportModal, KpiCard, ChartCard) rather than rebuilding screen chrome per feature.
- No `localStorage`, mock arrays, or hardcoded aggregate values anywhere — all data is Postgres → API → screen.
- Colors are CSS variables only (3-theme switch via `lib/theme.ts` / `ThemeSwitch.tsx`), never literal hex in components.
- Commit after each completed step with `feat:`/`fix:` style messages (see `17_README_Setup.md` §11).
