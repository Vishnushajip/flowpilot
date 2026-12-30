# Verification and demonstration

## Local coverage

The backend suite covers public URL filtering, markup extraction, proxy and CSRF checks, registration, role checks, rotation, replay, expiry, logout, recovery, verification, downgrade from 40 sites, schedule deduplication, signed success and failure events, duplicate captures, refunds, checkout signatures and AI response validation. Tests use isolated database names and an HTTP fixture for model output.

Playwright covers a phone-width public report, keyboard expansion, offline recovery, form validation, login, failed optimistic creation, permission denial, billing, session controls and logout. With `LIVE_AUDITS=1`, a third test creates a GitHub site, waits for the worker, opens the report, searches, pauses, edits and deletes it.

A local live crawl sampled six pages each on GitHub, Vercel and Mozilla. A blocked robots request on npm was handled as a failure. The homepage uses a snapshot from the GitHub crawl. Timing and score vary across runs. From the backend directory, `npx tsx scripts/sample.ts` writes fresh public crawl results under the ignored root `tmp` directory. Review results before updating the public sample.

The Razorpay test API authenticated, created an order and loaded hosted Checkout in Test Mode. Captured, failed and refunded events are also exercised through signed integration fixtures. A full provider-side checkout, refund and live webhook delivery still need staging validation. The deployment checks include SMTP authentication, Redis read/write operations and structured Groq output for GitHub and Mozilla reports. Test paid flows only in an isolated staging environment. A load test and independent security review are still outstanding.

## Suggested two-to-four minute walkthrough

1. Open the sample audit and expand one page to show where evidence comes from. Sign up with a test email.
2. Open Billing, select Pro and complete a sandbox checkout. Confirm the captured order before continuing.
3. Add a public URL, choose hourly monitoring and watch the first run change from queued to completed. Open the report and expand a finding.
4. Review the AI actions once the provider responds. Pause monitoring, then show the session and payment history.

Record only after setting up the external services. Keep payment details, credentials, email links and developer tools out of the recording.
