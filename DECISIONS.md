# Engineering decisions

## What runs

The Next.js App Router application and Express API are independent TypeScript projects. The API uses MongoDB for accounts, audits and queued work, and PostgreSQL for billing. The browser uses same-origin requests, TanStack Query, React Hook Form, Zustand and Zod. A real audit is available on the public sample page. No runtime service returns pretend results.

The first three decisions below carry the largest operational trade-offs.

### 1. Split financial records from product data

PostgreSQL provides relational constraints, event receipts and serializable payment transitions. The cost is eventual consistency between databases. Each subscription revision starts unsynced. A MongoDB transaction accepts only newer revisions, adjusts the site limits and creates a notification. PostgreSQL marks that revision synced after the transaction commits. Interrupted projections are replayed by reconciliation. Access checks also apply the term expiry immediately.

One active order key per owner prevents simultaneous outstanding checkouts. The gateway order, payment and refund IDs have unique constraints. Checkout verification uses the stored order ID, signed response and an authoritative fetch. The webhook validates the original bytes, hashes the signed body for deduplication and uses conditional transitions. Duplicate captures never restart the term. A full refund removes access only when it belongs to the active term.

Razorpay Orders fund 30-day fixed terms. Automatic recurring debits and mandates are outside this implementation. Plan change and cancellation are application operations, with payment capture, failure and refund events from Razorpay. Switching paid plans replaces the term without proration. Local setup uses sandbox payments. The operator selected live mode for the hosted app. Keep staging separate to prevent test orders from affecting live entitlements. Downgrading keeps the oldest one or ten websites eligible, pauses surplus sites and slows schedules exceeding the new limit. Deleting a site or upgrading recalculates eligibility without clearing manual pauses.

### 2. Use durable jobs with short-lived workers

MongoDB is already required, so a transactional queue can atomically reserve a due time, create its run and advance the schedule. The run identifier derives from site ID and due time. A worker atomically leases a job for 90 seconds, with Business audits ahead of standard audits. Retries use 30, 60 and 120 seconds of backoff. Abandoned leases become claimable again. The report commit checks lease ownership and stores one result. AI and email are separate jobs. A failed model call never discards an audit. Failed jobs are visible to administrators for 14 days.

Local Node Cron and signed QStash invocations call the same bounded worker. Optional Redis coordinates ticks, counters and completed report reads. Standalone local runs use MongoDB counters. The design trades continuous throughput for a small footprint and bounded serverless execution. SMTP and external model requests can repeat after a crash between provider acceptance and acknowledgement.

### 3. Crawl a small, public, static sample

The crawler resolves addresses, pins the checked address on each request, validates redirects, checks robots rules and identifies itself. It scans the supplied page and at most five eligible same-origin links. Each response is capped at 3 MiB. Requests have a 7.5-second timeout inside a 45-second audit budget. A failed entry page fails the run. A failed sampled link is recorded as a finding. Static HTML is parsed with parse5 and an iterative tree walk. This replaced Cheerio after dependency checks flagged its parser chain.

A category score is the rounded percentage of passed checks. The total is the rounded mean of the four category scores.

| Category | Checks |
| --- | --- |
| Performance | HTTPS, HTML response under 1.5 s and at most 500 KiB |
| SEO | Title, meta description, schema.org markup, robots file, XML sitemap and sampled link status |
| Accessibility | Language attribute and images without missing alt attributes |
| Content | One H1 and at least one additional heading |

These are reproducible heuristics. They cannot measure rendered Core Web Vitals, determine the quality of alt text or inspect JavaScript-only content. Optional PageSpeed data is omitted. Empty alt attributes are accepted for decorative images. The AI receives only saved report data and returns validated actions and expected impacts.

## Sessions and UI

The browser receives two authenticated, encrypted JWTs. Refresh is a single compare-and-replace of a digest. A valid but superseded token revokes its session. Tabs serialize renewal where Web Locks are available. Every protected request checks session and account status. See [security](SECURITY.md).

Website mutations and admin toggles save and update the cached list before the request completes. Failures restore that list and show an error. A confirmed response triggers a server refetch. Authentication, role elevation and transactions require confirmation. Partial search terms are debounced and queries are abortable.

## Scaling to 10,000 accounts

The first bottleneck is crawl throughput. Ten thousand daily sites average about seven audits per minute, before hourly accounts or retries. One three-minute trigger with three consumers and a small bounded batch cannot keep up. Partition scheduling by time and domain, fan out job identifiers into dedicated workers, enforce per-host concurrency and add distributed crawl budgets. Monitor queue age by tier, lease recovery, provider quotas, MongoDB working set, PostgreSQL connection pressure and projection lag. Move old report payloads into archival storage and add cursor pagination for long histories.
