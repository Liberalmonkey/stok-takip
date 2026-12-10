# Production deployment (Vercel + Supabase)

No Docker. The database, auth and file storage live in a Supabase cloud project; the Next.js app runs on Vercel (and, if you want, on your own computer against the same project). See `docs/SETUP.md` for local setup.

## 0. Before you start: one project per environment
The current project (`kqpqajqaphkxrdsvmevk`) holds test data (test user, demo and test organizations). Use a **new Supabase project for production** and keep this one for development and tests.

**Pick the region close to your users.** Every page load makes several database round trips, so distance adds up.
- The dev project is in `ap-northeast-1` (Tokyo). From Türkiye one round trip is ~250 ms.
- For users in Türkiye/Europe create the production project in **`eu-central-1` (Frankfurt)**. A Supabase project's region cannot be changed later.
- Set the Vercel Function Region to the same place (step 3.3).

## 1. Create the production Supabase project
1. https://supabase.com/dashboard → New project → region `eu-central-1`. Save the database password in your password manager.
2. Project Settings → API keys: note the **Project URL**, **publishable key** and **secret key**. The secret key is server-only; never put it in a `NEXT_PUBLIC_*` variable.
3. Apply the schema from your machine:
   ```bash
   npx supabase login
   npx supabase link --project-ref <prod-ref>
   pnpm db:push           # applies supabase/migrations/* to the linked project
   ```
   Relink to the dev project afterwards (`npx supabase link --project-ref kqpqajqaphkxrdsvmevk`) so `pnpm db:push`/`pnpm test:db` keep pointing at dev.
4. Never run `pnpm test:db`, `pnpm test:load` or `pnpm seed:demo` against production. They create (and the tests delete) organizations.

## 2. Supabase Auth settings (production project)
Authentication → URL Configuration:
- **Site URL:** `https://<your-domain>`
- **Redirect URLs:** `https://<your-domain>/auth/callback`; for preview deployments also `https://*-<vercel-team>.vercel.app/auth/callback`.

Authentication → Emails / SMTP:
- Configure **custom SMTP** (e.g. your mail provider). The built-in sender is limited to a few emails per hour and is meant for testing only. Magic links and sign-up confirmations depend on it.
- Keep **Confirm email** on.

Authentication → Passwords (Attack protection):
- Turn on **leaked password protection** (the only open security advisor finding; it requires a paid plan) and set a minimum length of 10+.

## 3. Vercel project
1. Put the code in a Git repository (GitHub/GitLab/Bitbucket) and import it at https://vercel.com/new. Framework: Next.js; install command `pnpm install`; build command `pnpm build` (defaults).
   Without Git you can deploy from this folder with `npx vercel` (preview) and `npx vercel --prod`.
2. Settings → Environment Variables:

   | Name | Production | Preview | Notes |
   |---|---|---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | prod project URL | dev project URL | public |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | prod publishable key | dev publishable key | public |
   | `SUPABASE_SECRET_KEY` | prod secret key | dev secret key | **Sensitive**, server-only |
   | `NEXT_PUBLIC_SITE_URL` | `https://<your-domain>` | leave empty | used for auth email links |

   Do **not** add `E2E_TEST_*` or `SEED_*` on Vercel.
3. Settings → Functions → **Function Region:** the same area as the Supabase project (`fra1` for `eu-central-1`; `hnd1` for the Tokyo dev project).
4. Settings → Domains: add your domain, then update the Supabase Site URL / Redirect URLs (step 2).
5. Deploy. Vercel adds HSTS on its domains; the app also sends its own security headers (`next.config.ts`).

## 4. First run
1. Open `https://<your-domain>/login`, switch to sign-up, create the owner account and confirm the email.
2. Create the organization and pick the industry preset (modules can be changed later in Ayarlar → Modüller).
3. Ayarlar → Organizasyon: check time zone and valuation method **before the first stock movement** (it locks afterwards).
4. Load master data with Ayarlar → İçe / Dışa Aktar (products, partners, opening stock). Download the templates there.

## 5. Releasing changes
1. New schema change = new file in `supabase/migrations/` (never edit an applied one).
2. Test on dev: `pnpm db:push && pnpm db:types && pnpm typecheck && pnpm test && pnpm test:db`.
3. Push the same migration to production (link prod, `pnpm db:push`, relink dev) **before** deploying code that needs it.
4. Deploy the app (Git push or `npx vercel --prod`).

## 6. Operations
- **Backups:** paid plans keep daily backups (Point-in-Time Recovery is an add-on). On the free plan take your own: `npx supabase db dump --linked -f backup.sql` (schema) and `--data-only` for data.
- **Monitoring:** Supabase → Advisors (security/performance) after each migration (`npx supabase db advisors --linked`), Logs → API/Postgres; Vercel → Logs / Observability.
- **Audit:** every business record change is in Ayarlar → Denetim Kaydı (immutable).
- **Stock corrections:** never edit tables by hand. Use adjustments, reversals (manual documents) or returns (order documents); the ledger is append-only.

## 7. Known limits
- Users must be online; there is no offline mode.
- Bulk import: up to 5 000 rows / 4 MB per file (Vercel request limit is 4.5 MB).
- Report screens show the first 500 rows; exports contain up to 50 000 rows.
- Load test (`pnpm test:load`): 60 concurrent issues on one stock row stay correct (no negative stock, Σ movements = level). Calls on the same row are serialized by design.
