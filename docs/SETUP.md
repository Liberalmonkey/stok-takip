# Setup (no Docker)

Database, auth and storage run on a **Supabase cloud project**. The app runs either on Vercel or on your own computer; both point at the same project.

## 1. Supabase project (once)
1. Create a project at https://supabase.com/dashboard (free plan is enough).
2. Project Settings → API: copy **Project URL**, **publishable key**, **secret key**.
3. Authentication → URL Configuration:
   - Site URL: your Vercel domain (or `http://localhost:3000` while testing).
   - Redirect URLs: `http://localhost:3000/auth/callback`, `https://<your-domain>/auth/callback`.

## 2. Apply the database schema
```bash
pnpm install
pnpm db:link      # asks for project ref + DB password
pnpm db:push      # applies (to the linked cloud project) supabase/migrations/*
pnpm db:types     # regenerates src/types/database.ts
```

## 3. Run on your computer
```bash
cp .env.example .env.local   # fill in the three keys
pnpm dev                     # development: http://localhost:3000
# or production mode on the same machine:
pnpm build && pnpm start
```

## 4. Deploy to Vercel
See `docs/DEPLOY.md` (separate production project, region, env vars, auth emails, release steps).

## 5. Useful scripts
```bash
pnpm test            # unit tests
pnpm test:db         # DB integration tests (dev project, E2E_TEST_* user)
pnpm test:load       # concurrent stock issues on one row (dev project)
pnpm seed:demo food_pharma   # demo organization for a preset (retail, wholesale, ecommerce,
                             # manufacturing, warehouse_3pl, service_parts, food_pharma, general)
```

Note: an internet connection is required; data lives in Supabase.
