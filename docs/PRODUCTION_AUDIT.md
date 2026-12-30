# RootLoom production audit

30 December 2026 · Branch codex/production-audit-3012 · Original baseline 3dde3da · Released source 5df4c0e

## Release assessment

The production cron configuration repair succeeded. The additional code was deployed at 17:59 IST after combined preview and production candidate checks. Payment sandbox, real role sessions and policy tests remain outstanding. No evidence from the sampled 5xx counts establishes a storefront-wide outage, lost revenue, an unauthorized export or an actual settlement discrepancy.

## Evidence and priority

P0 denotes a critical production failure, P1 high priority, P2 medium and P3 low. No ongoing P0 was confirmed. Dependencies rated critical by npm require release attention even when incident impact is unproved.

| Issue | Severity | Evidence | Root cause | Fix implemented | Verification status |
|---|---|---|---|---|---|
| Scheduled work rejected | P1 | 203 function 500s and 204 edge 500s in aligned 12h. Logs reported missing configuration | Production lacked CRON_SECRET. Local project metadata also identified a different project | Corrected local link, set sensitive production secret, rebuilt the live commit | Production scheduled runs returned 200 for all three routes. Follow-up 15m had zero 5xx |
| Privileged customer and campaign operations | P1 | Six exported server actions used the service client without a local role guard | Page access was insufficient protection for standalone operations | Check admin or superadmin before work, omit phone from sync projection, remove per-customer errors and report incomplete batches | Denied path tested with adapters. No real export or broadcast |
| Payment settlement | P1 | Browser verification returned a synthetic captured result with amount -1. Service accepted authorized status | Signature and settlement were conflated | Keep signature check, fetch provider payment, match IDs, amount and currency and require capture before atomic finalization | Mocked signature, mismatch, authorized and captured tests. Provider sandbox outstanding |
| Checkout confirmation and COD retry | P1 | Confirmation used an unscoped service lookup and rendered when missing. Retry ignored write result | No authoritative receipt gate or conditional update | User-scoped reads, paid or recognized COD state, anonymous redirect, conditional retry with conflict response, no success event on failed write | Chromium anonymous path and isolated state and race tests. Live transactions excluded |
| Public review content | P1 | Pending inserts default false in the action, detail query used an unrestricted service read. Raw structured data included review text | Publication filter and HTML-safe JSON serialization missing | Approved-only field selection, escaped JSON-LD in six script locations, review types synchronized | Serializer round trip and zero-row schema query passed. Direct database policy remains to verify |
| Critical dependency advisories | P1 | npm production audit found critical entries for Next.js, Sentry and cross-spawn | Installed versions included affected ranges | Next and matching eslint config 15.5.31, Sentry 10.78.3 and cross-spawn 7.1.2 override for major 7 | Final production dependency audit returned zero findings across all severity levels |
| Cron partial failure and API details | P2 | Worker result discarded, release and reminder failures could produce success, raw exception messages reached clients | Batch success was unconditional | 500 for terminal/internal failure, 503 for queued retry, 502 for failed reminder delivery. Safe event names, counts and request IDs | Isolated fault tests. No production jobs manually triggered |
| Product read and cache telemetry | P2 | Two product service calls, failed reads mapped to missing products, timeout callback ran after successful Redis operations | Duplicate paths and uncleared timer | Request-local memoization, maybeSingle with explicit error propagation, cleared timers | Regression tests cover miss, outage and timer. Load savings unmeasured |
| Mobile showcase and stale search test | P2 | 406px content at 390px viewport. Test relied on a rotating placeholder | Non-wrapping heading and fixed link. Test selectors drifted | Allow wrapping and use header textbox with actual results heading | See test report |
| Environment drift | P3 | CI Node 20, local 22.19, Vercel 26.x | Separate runtime configuration | Documented. No runtime switch | Reconcile in CI before next major upgrade |

## Architecture and request map

Next.js App Router with React 18.2, TypeScript 5.2, Tailwind, Radix, React Query and Framer Motion. npm lockfile. Vercel Fluid runs the server handlers. Middleware handles sessions, route policy, CSP, caching and rate limits. Supabase SSR and supabase-js talk to Auth, PostgreSQL via PostgREST, RPCs and Storage. No Prisma client or ORM pool was found. Upstash provides REST cache and rate limits with in-process fallback. Resend, Twilio and WhatsApp adapters handle communications. Razorpay handles payment. Sentry and PostHog provide monitoring and analytics. Next Image and Sharp optimize images. Invoice workflows include PDF tooling and Chromium. GitHub workflows cover quality gates and Supabase backups.

| Journey | Server path and principal work |
|---|---|
| Home, listing and collections | Layout, home sections and product services, Supabase and Redis, catalogue images and optional client fetches |
| Search | Header routes to /search, suggestion and click APIs, bounded search RPC and public cache |
| Product | Metadata and page share slug lookup, variants and images. Approved reviews and related products run concurrently |
| Cart and wishlist | Client state plus lib/actions/cart and wishlist when authenticated. Account pages and server actions use Supabase sessions |
| Checkout | Validate address, items, discounts and stock. COD or Razorpay order creation, verification, webhook and status polling. Confirm ownership before rendering order success |
| After sale | Account order details and returns, protected evidence, admin invoice and label generation |
| Background | Cron bearer validation, claim_next_job and recipient leases, notification dispatch claims, expired inventory release |

## Incident attribution

Previous deployment dpl_2P9rSKpR2djaVHkoPYd7Dko2hbBC and repaired dpl_7o13SP5MVn8u8CERW1bm3wxLgUe6 used the same source. In the aligned 23:30–11:30 IST baseline, GET /api/cron/process-jobs produced 143 function failures, GET /api/cron/release-payment-reservations 48 and GET /api/cron/abandoned-carts 12. The edge count for process-jobs was 144. A companion 18:04–06:04 UTC breakdown attributed all 203 function errors to the Vercel cron user agent, method GET and the older deployment. Sample logs include process-jobs at 11:20:22 and 11:25:22 IST. The guard returned before work, so no exception stack was expected. The CLI runtime result was capped at 50 entries. Metrics supplied aggregate counts. Production build events showed completed compilation and static generation. No build failure was found for the active deployment.

Delayed reminders, queued broadcasts and expired holds were possible. Verify queue age, failed dispatches, stock holds and order reconciliation through authorized operations views. A successful HTTP run does not establish that a backlog cleared. See PERFORMANCE_REPORT.md for the error-card interpretation and sample limits.

## Data, security and remaining work

- Repository inventory covers 66 page files, 28 route handlers and 78 migration files. Route and action inventories follow. Inventory is static. Manual review focused on higher-risk paths. It is not an assurance of every branch, all SQL grants or every customer journey.
- Checked definitions for ready jobs, expired leases, campaign recipients and reservation expiration indexes, atomic order finalization and reservation handling. Existing fallback for older RPC signatures needs staging verification. No database write, DDL, migration or production load test was run by the audit. A read-only zero-row review projection succeeded against the configured Supabase connection. Production migration history, query plans, saturation, lock waits and direct RLS behavior remain unverified.
- The original reviews migration grants public reads and owner updates. The checked-in schema history does not fully describe the live approval flag. Verify grants and policies in an isolated replica before any migration. Restrict approval to moderators at the database layer. Confirm rejection of unauthorized file reads, review image ownership, MIME and size controls in staging.
- Authenticated pages use Supabase user resolution. Invoice, notifications and label handlers include role checks. Webhook verification precedes processing. CSP still permits inline scripts and eval. Assess nonce migration and third-party compatibility. Inspect cookie, CSRF, CORS, rate-limit fallback and external-provider failure behavior with dedicated test identities. This was defensive source review and controlled functional testing, with no intrusive production probing.
- Only specific logging paths were hardened. Legacy provider errors, action responses, Sentry event scrubbing and message retention need a wider privacy review. The follow-up upgraded PostCSS, Puppeteer Core, Sharp, Zod and the form adapters. Removed the unused optional React Email renderer from the resolved tree. Existing Resend messages use HTML. The production-only audit is clean. CI runtime alignment remains open.
- No new paid service or public health endpoint. Use anonymous storefront and auth redirects for lightweight availability checks, and route-specific metrics for job health. Follow-up needs a sandbox settlement and replay run, guest and role fixtures, an isolated database, and measured production windows after approval.

## Handler inventory

| Route | Methods |
|---|---|
| /api/admin/invoice-templates/[id] | GET, PUT, DELETE |
| /api/admin/invoice-templates/[id]/versions/[versionId]/restore | POST |
| /api/admin/invoice-templates/[id]/versions | GET, POST |
| /api/admin/invoice-templates | GET, POST |
| /api/admin/notifications | GET |
| /api/admin/orders/[id]/invoice | GET |
| /api/admin/orders/[id]/label | POST |
| /api/auth/sms-provider | POST |
| /api/checkout/cod | POST |
| /api/checkout/validate | POST |
| /api/contact | POST |
| /api/cron/abandoned-carts | GET |
| /api/cron/process-jobs | GET |
| /api/cron/release-payment-reservations | GET |
| /api/feed.xml | GET |
| /api/feeds/google-merchant | GET |
| /api/payments/checkout | POST |
| /api/payments/failure | POST |
| /api/payments/status | GET |
| /api/payments/verify | POST |
| /api/payments/webhook | POST |
| /api/search/click | POST |
| /api/search | GET |
| /api/user/returns/evidence | GET |
| /api/user/returns | POST |
| /api/waitlist | POST |
| /auth/callback | GET |
| /image-sitemap.xml | GET |

## Pages

`/[slug]`, `/about`, `/account/addresses/[id]`, `/account/addresses/new`, `/account/addresses`, `/account/orders/[id]`, `/account/orders/[id]/return`, `/account/orders/[id]/return/success`, `/account/orders`, `/account`, `/account/payments`, `/account/profile`, `/account/security`, `/account/wishlist`, `/admin/admins`, `/admin/analytics`, `/admin/customers`, `/admin/inventory`, `/admin/invoice-management`, `/admin/marketing/banners/[id]/edit`, `/admin/marketing/banners/new`, `/admin/marketing/banners`, `/admin/marketing/campaigns/new`, `/admin/marketing/campaigns`, `/admin/marketing/collections/[id]/edit`, `/admin/marketing/collections/new`, `/admin/marketing/collections`, `/admin/marketing/coupons/new`, `/admin/marketing/coupons`, `/admin/marketing/sections/[id]/edit`, `/admin/marketing/sections/new`, `/admin/marketing/sections`, `/admin/marketing/seo`, `/admin/messages`, `/admin/orders/[id]`, `/admin/orders`, `/admin`, `/admin/pages/[id]`, `/admin/pages`, `/admin/products/[id]`, `/admin/products/new`, `/admin/products`, `/admin/returns`, `/admin/reviews`, `/admin/search-management`, `/admin/settings`, `/auth/auth-code-error`, `/auth/login`, `/auth/onboarding`, `/cart`, `/checkout/failed`, `/checkout`, `/checkout/success`, `/collections/[slug]`, `/collections`, `/contact`, `/legal/cookies`, `/legal/privacy`, `/legal/refund`, `/legal/shipping`, `/legal/terms`, `/`, `/product/[slug]`, `/search`, `/sentry-test`, `/shop`

## Server action modules

| Module | Named async exports |
|---|---|
| app/actions/newsletter.ts | subscribeToNewsletter |
| app/admin/admins/actions.ts | updateUserRole |
| app/admin/customers/customer-actions.ts | syncCustomersToResend, getAllCustomersForExport |
| app/admin/marketing/banners/banner-actions.ts | createBannerAction, updateBannerAction, toggleBannerAction, deleteBannerAction |
| app/admin/marketing/campaigns/campaign-actions.ts | getAudienceCount, createCampaignAction, sendCampaignAction, deleteCampaignAction |
| app/admin/marketing/collections/collection-actions.ts | saveCollectionAction, deleteCollectionAction, toggleCollectionStatusAction |
| app/admin/orders/actions.ts | updateOrderNotes |
| app/admin/orders/payment-action.ts | updateOrderPaymentStatus |
| app/admin/orders/refund-action.ts | processRefund |
| app/admin/orders/status-action.ts | updateOrderStatus |
| app/admin/returns/actions.ts | updateReturnStatus |
| app/auth/actions.ts | signInWithIdentifier, verifyOtpEx, signOutEx |
| app/auth/onboarding/actions.ts | completeOnboarding |
| app/checkout/actions.ts | validateCoupon, getOrderForRetry |
| lib/actions/address.ts | getAddresses, addAddress, updateAddress, deleteAddress, setDefaultAddress |
| lib/actions/admin-search.ts | getSearchAnalytics, getSynonyms, saveSynonym, deleteSynonym, getRedirects, saveRedirect, deleteRedirect, getSearchConfig, saveSearchConfig |
| lib/actions/cart.ts | getCart, addToCart, updateCartItem, removeFromCart, clearCart, mergeCart |
| lib/actions/order.ts | cancelOrder |
| lib/actions/product.ts | deleteProduct, deleteVariant, createProduct, updateProduct, getFilteredProducts, restockVariant |
| lib/actions/profile.ts | updateProfile |
| lib/actions/review.ts | approveReview, deleteReview, submitReview |
| lib/actions/wishlist.ts | getWishlist, toggleWishlist |

## Release file manifest

Paths relative to cb5ee2e. Pre-existing admin changes are excluded.

- app/actions/newsletter.ts
- app/admin/customers/customer-actions.ts
- app/admin/marketing/campaigns/campaign-actions.ts
- app/admin/products/_components/product-form.tsx
- app/api/checkout/cod/route.ts
- app/api/contact/route.ts
- app/api/cron/abandoned-carts/route.ts
- app/api/cron/process-jobs/route.ts
- app/api/cron/release-payment-reservations/route.ts
- app/api/payments/checkout/route.ts
- app/api/payments/failure/route.ts
- app/api/payments/status/route.ts
- app/api/payments/verify/route.ts
- app/api/payments/webhook/route.ts
- app/checkout/failed/page.tsx
- app/checkout/success/page.tsx
- app/layout.tsx
- app/product/[slug]/page.tsx
- app/shop/shop-content.tsx
- components/account/address-form.tsx
- components/home/faq-section.tsx
- components/home/product-showcase.tsx
- components/product/reviews.tsx
- components/seo/ProductSchema.tsx
- lib/cron-auth.ts
- lib/jobs.ts
- lib/payments/confirmed-order.ts
- lib/payments/providers/razorpay.ts
- lib/payments/service.ts
- lib/redis.ts
- lib/server-failure.ts
- lib/services/productService.ts
- lib/utils/auth.ts
- lib/utils/json-ld.ts
- middleware.ts
- next.config.js
- package-lock.json
- package.json
- playwright.config.ts
- tests/e2e/callback-security.spec.ts
- tests/e2e/cron-security.spec.ts
- tests/e2e/payment.spec.ts
- tests/e2e/search.spec.ts
- tests/e2e/storefront-audit.spec.ts
- tests/unit/production-audit.test.cjs
- types/database.ts
