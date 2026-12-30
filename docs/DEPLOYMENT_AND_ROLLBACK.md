# RootLoom deployment and rollback

## Live release · 30 December 2026

At 17:59 IST Vercel promoted [HfdDEYA7r4XdmA839bjE91CE7x5C](https://vercel.com/root-loom/rootloom/HfdDEYA7r4XdmA839bjE91CE7x5C). Both rootloom.in and www.rootloom.in and the scheduled jobs resolve to this production deployment. It uses source 5df4c0ee9f918fab081c2e33e931a6fd549c9a74, including the five main commits through cb5ee2e for GTM, GA4, Meta Pixel and Search Console. The immediately preceding live build was [EPEKrw5MnJSKyHfrv5vMXunaKiAY](https://vercel.com/root-loom/rootloom/EPEKrw5MnJSKyHfrv5vMXunaKiAY). Use that as the rollback target after confirming it is still appropriate.

The branch is codex/production-audit-3012. [Combined preview](https://rootloom-63hxapufa-root-loom.vercel.app) used an isolated app source copy excluding environment files and existing unrelated admin edits. The same copy was built with production settings and --skip-domain, tested, then promoted. The project uses Vercel Node 26.x and Fluid. Production and preview share sensitive provider bindings. No live payments or database writes were used as tests.

The deployment was made directly through the CLI. The remote main branch does not contain the audit changes. Integrate this branch before the next Git deployment or a new main build can replace the fixes. Review the Vercel CLI preview protection credential lifecycle. Do not publish its value.

## Configuration

- Keep CRON_SECRET set as a sensitive production variable. Vercel schedules supply it in the bearer header. A rotation requires a new production build. Do not copy the production secret to tests. The local Playwright server uses a dummy credential. Preview has no scheduled secret.
- Verify NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY for the intended database. Only public configuration belongs in client bundles.
- Verify NEXT_PUBLIC_SITE_URL, NEXT_PUBLIC_RAZORPAY_KEY_ID or RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET per environment. Check provider capture policy and callback URL. Confirm OTP and callback settings, Upstash REST URL/token, Resend, messaging and Sentry integration through the environment manager. No further production variables are required by the patch.
- No SQL migration is bundled. Validate review approval, title, images and profiles relation, reservation metadata, job RPCs, payment status, COD identifiers and finalize_paid_order signature on an isolated clone. Confirm the service role is never sent to the browser. Avoid privileged preview transactions unless the target database and provider accounts have been identified as disposable test resources.

## Checklist for future promotions

1. Check git status, review the diff against the current live revision and stage only audit work. Preserve app/admin/analytics/page.tsx, scripts/test-browser-admin-dashboard.js and tests/unit/admin-dashboard.test.cjs independently. Do not upload a dirty working tree.
2. On a clean checkout, run npm ci, npm ls --depth=0, npm audit --omit=dev, npm run typecheck, npm run lint, npm run test:unit, npm run test:checkout-concurrency, npm run test:launch-traffic, npm run build, npm run check:bundle-budget and npx playwright test --project=chromium --workers=2. Triage the remaining npm advisories. Confirm CI Node version compatibility and repeat on the deployment runtime.
3. Verify vercel whoami --scope root-loom and vercel project inspect rootloom --scope root-loom. Generate a preview from the reviewed commit and check the deployment ID, source and aliases. Use vercel curl with --deployment for protected previews. A Vercel sign-in redirect alone does not validate the app.
4. Test isolated customer and admin sessions, review moderation, consent-aware sync, order ownership, COD and captured, pending, failed, duplicate and delayed sandbox events. Confirm a single order and stock adjustment. Configure a test notification sink. An authorized payment must stay pending until capture. Verify status polling and webhook reconciliation. Use [Razorpay capture settings](https://razorpay.com/docs/payments/payments/capture-settings/) as the provider reference.
5. After release approval, merge through the existing reviewed main workflow, or build from that exact clean commit with vercel deploy --prod --scope root-loom. Use production environment bindings. Never promote a build carrying test service credentials.
6. Check /, /shop, a real product, /cart and /api/search?q=tee. Check that anonymous /admin, /account, /checkout and /checkout/success redirect to login. Without credentials cron requests should return 401. Observe normal scheduled runs rather than manually executing work. Confirm process-jobs every five minutes, release-payment-reservations every fifteen and abandoned-carts hourly. Inspect queue age, unknown dispatches, expired holds, webhook failures, payments pending capture and order totals.
7. Compare fully closed 15-minute windows first and 12h and 24h windows later. Filter production by deployment, route, response status and request method. Preserve totals alongside rates. See PERFORMANCE_REPORT.md. Use request IDs for exceptions and do not paste payloads or secrets into reports.

## Rollback

If pending payments increase unexpectedly, authorization, order or inventory invariants fail, or storefront 5xx regress, stop promotion and use Vercel Instant Rollback to the last verified healthy deployment. For this release the CLI equivalent is

```sh
vercel rollback https://rootloom-d3y8xyqyi-root-loom.vercel.app --scope root-loom
```

Verify the recorded deployment ID and aliases again before acting. Preserve the cron secret. Check storefront, job runs, capture reconciliation and alias routing after rollback. An application rollback cannot undo provider charges, dispatches or stock changes. Reconcile them individually using the payment and dispatch ledgers. Do not replay unknown deliveries, drop tables or blindly resubmit charges. If the baseline has been superseded, choose the latest verified replacement instead.
