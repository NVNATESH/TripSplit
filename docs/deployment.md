# Deployment

## Existing environment

- [Public Vercel site](https://tripsplit-alpha-black.vercel.app) and [project settings](https://vercel.com/my-work-6f46/tripsplit/settings)
- [TripSplit on Supabase](https://supabase.com/dashboard/project/cmgunjlpiamptwhhydjp), organization triptally, Mumbai ap-south-1
- Production uses the compiled static bundle from this workspace. The CLI link is stored under ignored .tmp/tripsplit/.vercel. No Git deployment is configured.

## Pending hosted setup

The database and compiled client are deployed. The Supabase dashboard redirect allowlist and email sender were not verified. Complete the URL configuration and provider steps below before relying on account emails. The Google option stays hidden unless explicitly enabled at build time. The browser connection could not access the signed-in Chrome dashboard during this deployment.

## Set up another environment

1. Create a Supabase project. Run both SQL files in `supabase/migrations` in timestamp order once in the SQL editor, or link an empty project and use `supabase db push`. For an existing populated database review names and permissions first. Do not run the development fixture on hosted production. The core migration creates the buckets and adds trips to Realtime. The second migration moves privileged RPC implementations to the private schema. Keep that schema outside the exposed Data API schemas. Both migrations have already been applied to the existing Mumbai project.
2. In Authentication → URL Configuration, set Site URL to the production origin. Add the exact /app and /auth/reset URLs to the redirect list. For this deployment use https://tripsplit-alpha-black.vercel.app/app and https://tripsplit-alpha-black.vercel.app/auth/reset. Include the corresponding localhost paths only where needed. [Open URL configuration](https://supabase.com/dashboard/project/cmgunjlpiamptwhhydjp/auth/url-configuration).
3. Enable email signup. Configure a sender and delivery provider appropriate to your usage. Verify confirmation and password reset links arrive and return to the right origin. For optional Google sign-in, create a web OAuth client with the Supabase callback URI shown under [Providers](https://supabase.com/dashboard/project/cmgunjlpiamptwhhydjp/auth/providers), supply the client ID and secret in Supabase, then set VITE_GOOGLE_ENABLED=true and rebuild. Keep client secrets and service keys out of the frontend.
4. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env.local for local builds or the Vercel project environment for remote builds. These two values are intentionally public. Run `npm ci`, `npm run lint`, `npm test`, `npm run build`, and `npm run e2e`.
5. To repeat this static deployment from the linked workspace, run `node scripts/stage.mjs` followed by `npx vercel deploy --prod --cwd .tmp/tripsplit`. Verify the project named by the CLI before publishing. For a fresh Vercel Git import, choose the Vite preset, use `npm run build`, set the output directory to dist and retain vercel.json for SPA routing.
6. Smoke test a deep link, account creation, login, reset, a two-account invitation, a private attachment and realtime changes. Ensure a signed-out visitor cannot fetch trip records. Review the database advisors after migrations. Run `npm run e2e` with SITE_URL set to the production origin for demo-only checks.

## Operations

Use a staging project before changing financial logic. Apply reviewed, versioned migrations to existing projects. Never replace the schema or reset a production database. Retain the previous deployment for rollback. Reverting a frontend does not revert a database migration. Monitor database size, Realtime connections, uploads, unused proofs, Auth delivery and plan limits. Test backup restores and document retention and access removal before inviting real groups.
