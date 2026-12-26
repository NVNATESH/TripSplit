# Verification record

## Passed

- npm run lint, npm run typecheck and npm run build. Vite produced a service worker with 20 precached assets totaling about 1.72 MiB. Rollup removed two unrecognized optimization comments in Zod. No build errors.
- npm test ran eleven tests across five suites. Financial checks include exact four-person settlement, weighted and percentage allocations, paise distribution, personal and mixed sources, individual allocations, refunds, overdraft rejection, duplicate IDs, custodian transfers and partial settlements.
- PGlite executed both SQL migrations and the fixture. The database test exercises authenticated roles, a nonmember read, denied direct writes, invitation claiming, repeated submission, confirmation authority, competing withdrawals, refunds, completion checks and ledger locking.
- The IndexedDB test uses fake-indexeddb. It verifies isolation and replay after a failed submission using the same ID. The React Testing Library test checks the demo link and theme control.
- The embedded PostgreSQL test also saves 30 successive revisions, retries every submission, rejects stale and unauthorized edits and confirms the resulting ledger totals.
- The five demo Playwright scenarios cover offline service-worker reload, desktop and mobile expense creation, persistence, reversal, recording and confirming four payments, a separate practice trip and contribution, and repeated mobile edits with history, reload and balance checks.
- A sixth local-only Playwright scenario simulates a signup 429 and verifies the retry timer, access to login and a single confirmation resend. Auth unit tests also cover recovery throttling and duplicate clicks. These tests use simulated provider responses and send no email.
- Production dependency audit reported zero known vulnerabilities at check time. The live project has 18 application tables, no seeded trips and a Realtime publication for trips. Role checks verified that anon lacks command execution and authenticated lacks access to private.post. The Supabase Auth settings endpoint returned enabled email signup and disabled Google OAuth.

## Required ledger result

| Member | Fair share | Starting balance | Final balance |
|---|---:|---:|---:|
| A | ₹900 | +₹1,400 | ₹0 |
| B | ₹900 | +₹500 | ₹0 |
| C | ₹900 | −₹400 | ₹0 |
| D | ₹900 | −₹900 | ₹0 |

The fund paid A ₹600. C paid A ₹400. D paid A ₹400 and B ₹500. The fund declined from ₹600 to zero and expense totals stayed at ₹3,600.

## Lighthouse on the deployed landing page

Three mobile Lighthouse 13.9.1 runs after fixing robots.txt gave a median performance score of 86. The results are synthetic measurements from this Windows environment. The accessibility score is only the automated subset of checks.

| Run | Performance | Accessibility | Best practices | SEO | LCP | Layout shift | Blocking time |
|---|---:|---:|---:|---:|---:|---:|---:|
| 1 | 64 | 100 | 100 | 100 | 3.3 s | 0.005 | 1520 ms |
| 2 | 86 | 100 | 100 | 100 | 2.9 s | 0 | 380 ms |
| 3 | 91 | 100 | 100 | 100 | 3.0 s | 0 | 200 ms |

The first run had a long main-thread task with no identified source. Recheck on physical mobile devices and collect real-user timing before drawing conclusions about a typical trip.

## Review notes

The follow-up migration moved the privileged functions into the private schema. Public RPCs use caller permissions. A hosted, rolled-back SQL test with two temporary identities verified cross-user isolation, invitation claiming, duplicate submission, expense retrieval and organizer-only audit reads. No test account or transaction persisted. This checks the database independently of browser sign-in. The warning-level Supabase advisor recheck returned only [leaked password protection disabled](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection), a Pro feature. Fourteen internal RLS tables have no client policies and deny access by default. Do not grant client access merely to silence these notices. Seek an independent review before opening the service to untrusted groups.

An embedded database serializes connections. The test submits simultaneous promises but does not establish multi-session throughput or prove production concurrency behavior. No automated test created real email accounts, sent messages, performed UPI payments, tested Google OAuth, verified cross-device Realtime, or exercised real private uploads. Verify those flows with controlled users and confirm role handling and data privacy before rollout. No manual screen-reader or comprehensive WCAG conformance review was performed.
