# RootLoom verification record

30 December 2026 · Windows · Node 22.19.0 · npm · Playwright 1.58.2 Chromium. Local browser tests used a production build on loopback. Preview used Vercel Node 26.x. All checkout and provider unit fixtures used synthetic records.

## Production verification · 30 December, 17:59 IST

Source 5df4c0e was built with production bindings, smoke-tested before promotion and then confirmed on both domains via the alias API. Vercel production deployment HfdDEYA7r4XdmA839bjE91CE7x5C and all three cron definitions match. The combined local build and the Vercel build generated 41 static outputs. The merged browser run passed all 19 cases. Additional tests in 747c307 cover role-authorized export, repeated capture, failed writes and unmatched payment reports.

At 390px, live home, shop, product and cart returned 200 and each had 390px document width, no page exceptions or first-party 5xx. Anonymous admin, checkout and success returned 307 to login. Search and Google verification returned 200. Meta Pixel requests to connect.facebook.net reset in this network on each page. Analytics delivery is unverified. A separate local diagnostic also observed a 127.0.0.1 versus localhost CSP mismatch that did not recur on the public domain. The policy was not relaxed.

The 18:00 IST scheduled process-jobs and release-payment-reservations runs returned 200. Earlier abandoned-carts runs at 16:30 and 17:30 returned 200 on previous deployments. Its first scheduled run for this release is at 18:30. A deployment-filtered 5xx log query from 18:00 through approximately 18:01 returned no entries. This is an initial check, not a long-term error rate. The initial 50 mixed log entries were 34 HTTP 200, five 304 and eleven 307.

The configured Supabase connection accepted zero-row projections for orders with nested products and variants, payments, payment attempts, jobs, profiles and reviews. No actual customer records were fetched by these checks. Vercel binds the same sensitive provider settings to preview and production. Separate staging access was not supplied.

## Commands and outcomes

| Command or check | Result |
|---|---|
| npm ls --depth=0 | Passed before and after package changes |
| npm install --package-lock-only --ignore-scripts --no-audit --no-fund, then npm install --ignore-scripts --no-fund --no-audit | Passed in isolated manifest copy and working tree respectively. A separate clean npm ci --ignore-scripts completed for the final lock |
| npm audit --omit=dev --json | Initial 3 critical, 21 high, 28 moderate, 1 low. Intermediate 20 high and 29 moderate. Final production-only audit passed with 0 findings on the installed and clean trees |
| npm run typecheck | Passed. First run caught missing review title and images types, corrected against SQL and zero-row Supabase read |
| npm run lint | Passed |
| npm run build | Passed with Next 15.5.31, 41/41 static outputs. Stale browser data warning. Earlier cold build warned about guarded process.version use in Upstash telemetry imported by rate limiting. Warm compilation alone cannot establish removal |
| npm run check:bundle-budget | Passed, admin order page server bundle 67,515 bytes against 256,000 |
| npm run test:unit | 36 passed, zero failures or skips |
| npm run test:checkout-concurrency | Six simulated scenarios passed, including delayed webhook retries, reservation TTL, racing expiry and last-item contention |
| npm run test:launch-traffic | Workload model completed. No live traffic generated or capacity demonstrated |
| npm run test:e2e:smoke -- --workers=2 --reporter=line | 14 passed on intermediate build. All included again in final browser suite |
| node node_modules/@playwright/test/cli.js test --project=chromium --workers=2 --reporter=line | Final 19 passed in 32.3 seconds. No failures or skips |
| Vercel preview | READY. Protected preview checked via Vercel CLI. GET /, /shop, /cart and /api/search?q=tee returned 200. Anonymous /admin, /checkout and /checkout/success with a synthetic reference returned 307 |
| Production read-only verification | Domain and alias binding, active commit, cron settings, runtime and build logs, metrics and public GET /shop verified. No manual authenticated cron calls |

## Regression coverage

- Before the changes, four isolated tests failed for ignored worker outcomes, partial release failures, spurious Redis timeout and invalid contact bodies. They now pass. Additional tests exercise idle, retry, exception and terminal jobs, duplicate reminder claims, failed reminder delivery and safe error output.
- Review JSON serialization round trips, product query miss versus outage, role denial before privileged work, COD conditional writes, customer confirmation states, payment and webhook signature checks with synthetic keys, ownership, currency, amount and capture were checked offline. The capture success test checks arrival at the atomic RPC boundary. It does not commit an order.
- The browser suite covers login UI, account and five admin redirects, checkout redirects, callback without credentials, public cron denial, search caching, pending payment timeout, search submission and guest cart persistence. A test for displaying anonymous confirmation from a query parameter was replaced with a redirect and no-confirmation assertion.
- Search initially timed out because the rotating placeholder no longer contained the expected word. The test now locates the desktop header textbox and verifies the submitted query and matching results heading. An initial guest-cart skip was resolved by waiting for the catalogue and selecting an available color before size.
- At 390px the homepage initially measured 406px and the shop measured 394px after font loading. The showcase now wraps, and mobile category margins match their container. Final journeys at 390×900 and 1440×900 covered home, shop, product and cart. Both recorded four console errors after the analytics merge, zero uncaught exceptions and zero same-origin 5xx. See production verification above. The browser checks DOM width and image presence, not all image bytes or pixel-level visual fidelity. A server-side session-missing diagnostic appeared during anonymous browsing.
- A zero-row Supabase select checked the review columns, profile relationship and approval predicate without collecting customer records. No destructive migration, transaction load, real purchase, signup, external message or admin mutation was performed.

## Release gates still open

The local staging payment secret and webhook secret are placeholders. A safe test customer, disposable admin, isolated database and provider environment were not verified. Real OTP delivery, registration, logout, password recovery, session refresh, profile and address writes, wishlist synchronization, discount redemption, test-mode capture and failed/refunded payment reconciliation, fulfillment, tracking and admin CRUD, media, analytics and campaign delivery remain unverified end to end. Do not run these against production as substitutes. Search filters and sorting combinations, full inventory consistency under real contention, direct storage and RLS policies, all role combinations, Firefox, WebKit, real-device responsiveness and Core Web Vitals need follow-up. Configured Playwright discovery covers tests/e2e only. Older top-level specifications were not counted.

The audit source is live. The comparative data in PERFORMANCE_REPORT.md measures the earlier configuration repair. Repeat percentile measurements after a comparable traffic window.
