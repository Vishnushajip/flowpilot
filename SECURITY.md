# Security model

## Trust boundaries

- Only the Next.js server knows the upstream origin and shared proxy credential. It forwards allowlisted headers and bounded JSON. Protected writes require the expected browser origin and a custom header. Use TLS on both connections. Razorpay Checkout and its frame communicate with Razorpay directly.
- The browser owner can inspect same-origin URLs, submitted data and returned JSON. No browser-held secret can conceal that data from its owner. The application uses HTTPS for transport and JWE for token confidentiality.
- Argon2id protects passwords. Access and refresh tokens are encrypted with JOSE direct encryption and AES-256-GCM using an independent server key. Issuer, audience, expiry and authentication tag are verified. Cookies use HttpOnly and SameSite Lax, plus Secure in production. Rotate the key and clear sessions together if compromised.
- Session records store a refresh digest. Logout, account disable and password reset revoke sessions. Recovery tokens are random, hashed, expiring and consumed transactionally. The email link places the secret in a fragment to avoid server URL logs. Verification is available without gating local Free access. Audit alerts require verified email.
- Mongoose filters use validated strings and scoped owner IDs. Search expressions are escaped. Server-side role checks protect administrative actions. Admin changes are logged. Rate limits use Upstash or shared MongoDB counters. Only safe error messages, request IDs and limited operational metadata are logged.
- The crawler accepts standard public HTTP(S) addresses, rejects embedded credentials and literal IPs, checks all resolved addresses, disables connection reuse and pins its chosen IP. Redirects are checked again. Raw HTML never reaches the AI provider. Use a dedicated egress policy to independently block metadata, private networks and internal DNS destinations.
- Payment amounts are integer paise on the server. Checkout defaults to test mode. Live mode requires HTTPS, an explicit mode selection, matching keys and a webhook secret. Live payment webhooks are also checked against the payment provider before changing access. Billing is unavailable without PostgreSQL. Callback signatures and raw-body webhook HMACs are checked before applying payment events. SQL and MongoDB revisions make projections replayable. The worker route requires QStash verification against the exact URL and body.

## Before opening access

1. Generate fresh secrets for each environment. Rotate any credential previously shared in a message. Use secret stores and restricted database users. The local MongoDB helper binds to loopback without authentication for single-user development.
2. Configure Gmail and validate delivery, quotas, verification and reset flows. Enforce verification before allowing untrusted users to schedule scans. Add site ownership validation and per-target budgets before accepting arbitrary high-volume activity.
3. Restrict service egress, review provider retention terms and audit URL query parameters for sensitive material. Avoid adding URLs with signed parameters or private content. Add backups, retention rules, alerts, production log sinks, and administrator MFA.
4. Test a full signed gateway delivery, refund, gateway retry and reconciliation lifecycle. Only full refunds are modelled. Manually review ambiguous payments and abandoned orders. Review a production Content Security Policy against the exact gateway domains in use. The current frontend sets framing, MIME, referrer and device policies.
5. Review Remotion licensing for the intended organization. Validate provider pricing and runtime budgets before enabling schedules. Configure staging separately.

Keep private reports, logs, credentials, recovery links and provider dashboards out of screenshots and public issue reports. Report suspected exposure privately to the repository owner.
