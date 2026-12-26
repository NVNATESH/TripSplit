# TripSplit

Travel Together. Settle Smarter.

[Website](https://tripsplit-alpha-black.vercel.app) · [Practice trip](https://tripsplit-alpha-black.vercel.app/demo/demo) · [User guide](docs/guide.md) · [Deployment](docs/deployment.md) · [Architecture and data model](docs/architecture.md) · [Verification](docs/verification.md)

TripSplit records group travel expenses, shared cash and payments in one currency per trip. Members hold and transfer the actual money. No payment gateway, bank credentials or server secret is needed in the client.

## Run locally

Use a recent Node.js 22 or 24 release and npm. The verified Windows environment used Node 25.2.1 and npm 11.19.1. From the project root run

```sh
npm ci
npm run dev -- --host 127.0.0.1
```

Open http://127.0.0.1:5173. The landing page and Explore Demo work without environment variables. Demo data lives under a separate IndexedDB key. Reset demo discards all practice changes in that browser.

For real trips, copy `.env.example` to `.env.local` and supply the Supabase URL and publishable key. Restart Vite after edits. This workspace already has an ignored local configuration for the hosted project. For a disposable local backend, install Docker and Supabase CLI and run `supabase start`. Use the local URL and public key it prints. Create an account from the app. The optional `supabase/seed.sql` can then be executed in the local SQL editor. It skips an empty Auth database and never belongs in production. It gives the first local Auth user the A slot.

## Check changes

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run e2e
npm run preview
```

Playwright uses installed Chrome and the compiled site on port 42961. Set CHROME_CHANNEL to msedge to use Edge. Set SITE_URL to run the same demo-only tests against a deployed origin. Build after source changes. The service worker is enabled in production builds. Tests run migrations against an ephemeral PostgreSQL engine with stub Auth and Storage schemas.

## Source map

- `src/lib/finance.ts` handles integer amounts, apportionment, ledger projections, refunds, settlement matching and invariants.
- `src/services/api.ts` separates Supabase, the sandbox, cached reads and the account-specific outbox.
- `src/layouts/Workspace.tsx` connects routing, Realtime, authentication, queries and dialogs.
- `src/features` contains trips, auth, expenses, contributions, transactions, budgets, settlements and reports. The shared overview and member breakdown live in `src/pages/Overview.tsx`.
- `supabase/migrations` contains the schema, permissions, storage buckets and atomic SQL functions. This application uses database RPCs directly. It requires no Edge Function.
- `src/tests` and `tests` cover the ledger, persistence and user journeys.

## Scope

Google OAuth requires separate provider configuration. Public profile and cover pictures must be safe to share. Receipts are private. This repository includes starter privacy, support and terms copy. Review it and provide an operator contact, data retention policy and incident process before general release. See the verification notes for remaining launch checks.
