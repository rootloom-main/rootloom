# RootLoom performance and cost report

30 December 2026 · root-loom/rootloom · Vercel Pro · Fluid

## Production measurements

The screenshot has no absolute start time. The independent baseline uses completed five-minute UTC buckets from 29 Dec 18:00 through 30 Dec 06:00, end exclusive (23:30–11:30 IST). It spans the cron configuration repair. These figures predate the 17:59 IST release. The first production checks are recorded in TEST_REPORT.md.

| Measure | Screenshot, rolling 12h | Aligned 12h query | Objective |
|---|---:|---:|---:|
| Function invocations | 620 | 756 | Track by workload |
| HTTP 5xx / function invocations | Dashboard error card 80.7% | 203/756, 26.85% | Below 0.1% sustained |
| HTTP 5xx / edge requests | Unknown | 204/3,632, 5.62% | Below 0.1% sustained |
| Product count / failures | 209 / 0 | 226 / 0 | No regressions |
| Product response p75 | 1,460 ms | 1,375 ms | Under 1,000 ms |
| Function TTFB p75 | 373 ms | 105.5 ms | Under 500 ms |
| Active CPU p75 | 136 ms | 100 ms | Monitor |
| Throttling p75 | 18.8% | 13.12% | Reduce |
| Cold starts | 1.8% | 14/756, 1.85% | Below 5% |
| Average memory | 244 MB / 2.05 GB | No comparable average measured | Monitor |
| Timeouts | 0% | No 504 status, exact timeout metric unverified | Near zero |

These columns describe different time windows. Their difference cannot be credited to the patch. Vercel counts edge requests and function executions separately. The observed one-count difference in 500s occurs on process-jobs. Its precise attribution is unknown. No attempt was made to match requests using customer identifiers.

## Why 80.7% is plausible

[Vercel Observability](https://vercel.com/docs/observability) distinguishes failed invocations from CDN traffic. The dashboard screenshot does not specify the weighting of the summary. Group vercel.function_invocation.count by http_status at 5m granularity and compare two calculations. The sum of 5xx divided by total invocations is 26.85%. Giving each non-empty bucket equal weight produces 79.45% across the 144 buckets. One failing scheduled invocation in a quiet bucket can produce 100%, while many successful visits can occur in a single busy bucket. This supports a time-bucket explanation. Reproduction of the exact 80.7% requires the original chart timestamps and aggregation definition. The chart alone cannot quantify customer failures.

## Matched production windows around configuration repair

| 30 Dec IST | Function 5xx | Edge 5xx |
|---|---:|---:|
| 11:10–11:25 | 4/10 (40%) | 4/43 (9.30%) |
| 11:30–11:45 | 0/5 | 0/26 |

Excluded 11:25–11:30, which includes alias switching and three intentional 401 checks. The after window includes successful scheduled runs. These are small samples with different traffic composition. Recheck over full 12h and 24h periods before declaring an SLO met.

## Performance work

- Product rendering was the top CPU consumer in a separate 18:04–06:04 UTC query (~18.7 CPU seconds vs ~10.3 on home). The page and metadata both called the same service. React cache now shares that read within a render, including the Redis lookup. Existing 900-second route revalidation and 1,800-second Redis TTL were not increased. The build classifies product and shop as dynamic. Validate stock and price at checkout. Review Redis invalidation on catalogue and inventory writes before extending caching.
- The public review query projects only displayed columns and the display name, selects approved rows, and maps at most ten entries for JSON-LD. Reviews and recommendations still run concurrently. Consider pagination with an independent aggregate for large review histories.
- Redis successful calls previously left a 150 ms timeout running. The timer now clears on resolution or rejection. The test reproduced a false warning before the fix and none after. Underlying slow network calls are not cancelled by this timer.
- Local static generation showed individual slow catalogue reads. Local Redis was disabled and local network timing is not representative. The production project lists both Upstash settings. No production cache-hit ratio, SQL execution plans or causal relation between throttling and product latency was established.
- The three schedules total 408 planned calls per day. Retain reservation expiry and queue cadence until measured backlog justifies changing them. Avoid duplicate dispatch, cap batches and retain the existing claim indexes. No hosting upgrade is justified by this sample.
- A verified browser payment now requires one additional Razorpay read for settlement checks. Measure provider latency and pending outcomes before rollout. Avoid caching personalized, checkout and admin data.

The local build reported 386 kB first-load JS for product, 349 kB for shop and 175 kB middleware. Inspect shared layout providers and defer nonessential client integrations before expanding bundles. No before/after latency, bandwidth, billing, LCP, CLS or INP benefit is claimed. Capture field p75 for mobile and desktop with matching routes, regions, cache states and release windows. Targets are LCP ≤2.5 s, INP ≤200 ms and CLS ≤0.1.

## Reproduction

Run vercel metrics with --prod --scope root-loom --since 2026-12-29T18:00:00Z --until 2026-12-30T06:00:00Z -g 5m -F json. Use vercel.request.count and vercel.function_invocation.count grouped by http_status. Filter http_status ge 500 and group separately by route. For start type use function_start_type. For durations use the summary p75 on vercel.function_invocation.ttfb_ms, function_cpu_time_ms, cpu_throttle_percent and response_time_ms, restricting response time to route eq '/product/[slug]'. Never average percentiles across buckets.

## Follow-up production sample

11:30–11:55 IST on 30 December had 19 invocations, 15 HTTP 200 and four HTTP 404, with zero 5xx. All eight scheduled runs returned 200 (five worker, two reservation and one reminder). The four 404s were POST /shop. All four emitted missing Server Action warnings. GET /shop separately returned 200. A stale browser bundle after a redeploy is one explanation. Invalid action requests are also possible. The original client release was not established. Inspect deployment skew protection and track action failures by deployment before changing routing. Never automatically replay a mutation. The sample is too small to demonstrate a sustained rate below 0.1%.
