# Stok Takip — Project Rules

Multi-tenant inventory & business operations SaaS. Next.js (Vercel) + Supabase. Full design: `docs/MASTER_PLAN.md` (source of truth for schema, tokens, IA, roadmap). Read the relevant section there instead of re-deriving.

## Communication
- Talk to the user in Turkish, concise and structured.
- Code, SQL, comments, file names, docs: English. UI text: Turkish via next-intl (`src/i18n/messages/tr.json`, `en.json` mirror). Never hardcode UI strings in components.

## Stack
Next.js (App Router, RSC, Server Actions) · TypeScript strict · Tailwind v4 · shadcn/ui · TanStack Table · Zod · React Hook Form · next-intl · next-themes · cmdk · `@supabase/ssr` · pnpm. Tests: Vitest, pgTAP, Playwright.

## Next.js 16 notes
- Read `node_modules/next/dist/docs/` before using unfamiliar APIs (see AGENTS.md).
- `middleware` is now `src/proxy.ts`. `cacheComponents` is **off**: the app is fully dynamic and per-tenant.
- Route prop types `PageProps<"/route">` / `LayoutProps` come from `next typegen` (run by `pnpm typecheck`).

## Architecture rules
- Tenancy: every tenant table has `org_id`. Org in URL: `/[orgSlug]/...`.
- RLS on every table. Helpers live in `private` schema (`private.user_org_ids()`, `private.has_perm(org, perm)`); wrap in `(select …)` in policies.
- Stock: **never** update quantities directly. All changes go through SECURITY DEFINER RPCs that write `stock_movements` (immutable) and update the `stock_levels` projection. Corrections = reversal movements.
- Movements created by order documents (goods receipt, shipment, return) cannot be reversed in the ledger; correct them with a return.
- Unchecked switches are absent from FormData: boolean form fields use `zBool` (optional).
- RPCs: `security definer`, `set search_path = ''`, explicit permission check, fully-qualified names.
- Mutations: Server Action → Zod → Supabase (user JWT) → `revalidatePath`. Service role only in `src/lib/supabase/admin.ts` (server-only).
- Permission map lives in two mirrored places: SQL `private.role_permissions` and `src/lib/auth/permissions.ts`. Change both together.
- Features: `src/features/<domain>/{actions,queries,schemas}.ts` + `components/`.
- Reports: SQL `report_*` RPCs (security invoker, `reports.read`). Column specs in `src/features/reports/datasets.ts` drive report tables, CSV/XLSX export (`/[orgSlug]/export/<dataset>`) and import templates. Imports go through `import_*` RPCs (dry run first, all-or-nothing).
- Feature flags: `organizations.settings.features`; UI hides by flag (`src/lib/features.ts`).

## Conventions
- Migrations: `supabase/migrations/YYYYMMDDHHMMSS_<name>.sql`, never edit an applied migration; add a new one.
- After schema change: regenerate `src/types/database.ts`.
- Theme tokens: `src/app/globals.css` (Net2Lead palette, see MASTER_PLAN §4). Use semantic classes (`bg-background`, `text-primary`), never raw hex in components.
- Quantities/money: `numeric(18,4)`; format with `Intl` `tr-TR`.

## Token-saving
- Don't re-read MASTER_PLAN whole; grep the section you need.
- Show diffs, not whole files. Keep files small and modular.
- Update the status table below at the end of each phase.

## Commands
- `pnpm dev` · `pnpm build` · `pnpm start` · `pnpm typecheck` · `pnpm lint`
- `pnpm db:link` / `pnpm db:push` / `pnpm db:types` — against the **cloud** Supabase project.
- `pnpm seed:demo <preset>` (demo org) · `pnpm test:load [n]` (ledger concurrency) — dev project only. Production steps: `docs/DEPLOY.md`.
- After each migration: `npx supabase db advisors --linked`. Accepted findings: SECURITY DEFINER RPCs (each checks permissions), unindexed `*_by` user FKs.
- **No Docker, no local Supabase stack** (user decision). Local use = `pnpm dev`/`pnpm start` pointed at the cloud project. Setup: `docs/SETUP.md`.
- DB tests: `pnpm test:db` (Vitest, `tests/db/`) against the cloud project with the E2E user; each run creates and deletes a throwaway org. Never a local container.
- Stock RPC errors use SQLSTATE `ST001` insufficient stock, `ST002` lot/serial/expiry, `ST003` invalid document state (mapped in `src/lib/action-result.ts`).

## Environment
- Supabase dev project ref `kqpqajqaphkxrdsvmevk`, region ap-northeast-1 (Tokyo) (linked via CLI; `db push` needs `--remote`). Production should be a separate project in eu-central-1. Project MCP config in `.mcp.json`.
- E2E test user creds live in `.env.local` (`E2E_TEST_*`), dev only.

## Phase status
| Phase | Status |
|---|---|
| 1 Research & plan | ✅ approved |
| 2 Scaffold, auth, org/RBAC, shell | ✅ approved (invitation UI deferred to Settings/Members) |
| 3 Catalog & warehouses | ✅ approved (modules toggle UI deferred to Phase 6 presets) |
| 4 Stock ledger | ✅ approved |
| 5 Partners, PO, SO | ✅ approved (returns, invoices, payments; DB tests `pnpm test:db`) |
| 6 Dashboard, reports, import/export, audit | ✅ approved |
| 7 Hardening & deploy | ✅ done, awaiting approval (advisors, saved views, security headers, `pnpm seed:demo`, `pnpm test:load`, `docs/DEPLOY.md`) |
