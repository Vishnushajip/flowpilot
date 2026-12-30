# FlowPilot

[![FlowPilot checks](https://github.com/Vishnushajip/flowpilot/actions/workflows/ci.yml/badge.svg)](https://github.com/Vishnushajip/flowpilot/actions/workflows/ci.yml)

FlowPilot visits a public website on a schedule, scores the homepage and up to five linked pages, and stores each report. Paid plans add AI recommendations based on the report. Sign up to add your website and run live audits.

## Run locally

Use Node.js 22.18+ and npm. On Windows, macOS or Linux, open two terminals in the repository root. The local helper starts persistent . and a single-member MongoDB replica set on loopback. It downloads database binaries on first use. Allow extra time on a slow connection.

In the first terminal, run

```sh
npm ci
npm --prefix backend ci
npm --prefix frontend ci
npm run setup
npm run db
```

Leave it running. After **MongoDB and . ready** appears, use the second terminal.

```sh
npm --prefix backend run generate
npm --prefix backend run migrate
npm --prefix backend run demo
npm run dev
```

Open [FlowPilot](http://localhost:3000). Sign up, or use the locally generated account in `.data/demo.txt`. The optional demo command checks GitHub and schedules its first audit. For a fresh account, enter a public HTTPS URL under **Websites**. Select the site to see its first report. Local cron checks the queue every five seconds. Stop both terminals with Ctrl+C.

- Use **localhost** for the website. The backend validates the exact browser origin.
- The optional demo has ordinary user privileges. To manage accounts, sign up separately, run `npm --prefix backend run admin -- your-email@example.org` with the registered address, then sign in again.
- The database helper uses ports 27027 and 55432. The application uses 3000 and 5000. For managed databases replace the URLs and skip the helper and demo commands. MongoDB transactions require a replica set.
- The setup script preserves existing files. It generates matching proxy credentials and a 256-bit encryption key. Keep both `.env` files, test logins, local databases and private keys out of Git.

## Plans

| Plan     | 30-day price | Sites     | Fastest interval | AI                  |
| -------- | ------------ | --------- | ---------------- | ------------------- |
| Free     | ₹0           | 1         | Daily            | No                  |
| Pro      | ₹499         | 10        | Hourly           | Yes                 |
| Business | ₹1,499       | Unlimited | 15 minutes       | Yes, priority queue |

A confirmed payment starts a 30-day term. Renewal is manual. Cancellation takes effect immediately. The billing page shows previous orders, current limits and expiry. The administrator can initiate full refunds.

## Configure integrations

The free audit path works without external credentials. The API reports missing service configuration instead of generating artificial results. Restart the apps after editing environment files.

| File            | Values                                                                                              | Purpose                                                                                           |
| --------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `backend/.env`  | `APP_URL`, `PORT`, `MONGODB_URI`, `DATABASE_URL`                                                    | Website origin, local listener and pooled database connections                                    |
| `backend/.env`  | `JWE_ENCRYPTION_KEY`, `PROXY_SECRET`, `JWT_ACCESS_MINUTES`, `JWT_REFRESH_DAYS`                      | 64 hex characters for JWE, independent proxy secret, access and refresh lifetimes                 |
| `backend/.env`  | `RAZORPAY_MODE`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`                | Use test keys locally. Live mode requires HTTPS, matching live keys and a separate webhook secret |
| `backend/.env`  | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_APP_PASSWORD`, `SMTP_FROM_NAME`, `SMTP_FROM_EMAIL`     | Gmail SMTP with STARTTLS on port 587. Use a Gmail app password and permitted sender               |
| `backend/.env`  | `AI_PROVIDER`, `AI_MODEL`, `AI_API_KEY`                                                             | OpenAI-compatible base URL, model and key. Defaults to the OpenRouter free router                 |
| `backend/.env`  | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`                                                | Optional shared rate limits, immutable report cache and scheduler gate                            |
| `backend/.env`  | `QSTASH_URL`, `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY`, `WORKER_URL` | External scheduling. The token is only needed when registering the schedule                       |
| `frontend/.env` | `BACKEND_INTERNAL_URL`, `PROXY_SECRET`, `NEXT_PUBLIC_GITHUB_URL`                                    | Server-side proxy target, matching proxy secret and public repository link                        |

The [production website](https://flowpilot-vs.vercel.app) is configured for live Razorpay payments. Use a separate database and test keys for any checkout walkthrough. Never pay to test the production deployment.

For the test gateway, enable automatic capture and configure the webhook as described in [deployment](docs/deployment.md). Choose **Billing → Switch to Pro → Continue to checkout**. Use the [Razorpay sandbox flow](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/) and its mock bank success or failure page. Never enter real payment credentials. A failed or unconfirmed payment cannot unlock a plan.

### Check the Redis connection

Keep both Upstash REST variables in `backend/.env`. Use the HTTPS endpoint and a write-capable REST token from the same [Upstash database](https://console.upstash.com/). After changing them, restart Express and run `npm --prefix backend run redis:check`. The check writes, reads and deletes a random key with a 30-second expiry. It never prints credentials.

The shared client in `backend/src/lib/redis.ts` keeps development and production keys separate. The API uses fixed windows with hashed rate-limit identifiers. If Redis is unavailable, MongoDB enforces a separate counter for the current window. A quota denial from Redis still returns HTTP 429. Completed reports are cached for ten minutes after an ownership check. The local scheduler uses its existing overlap protection to avoid idle Redis traffic.

## Verification

Run API tests with the local databases up, after migration. Run browser tests with both applications up. Run builds separately from development servers to avoid generated-file conflicts and locked Prisma DLLs on Windows.

```sh
npm --prefix backend run lint
npm --prefix backend run check
npm --prefix backend test
npm --prefix backend run build
npm --prefix frontend run lint
npm --prefix frontend run check
npm --prefix frontend run build
cd frontend
npx playwright install chromium
npm test
```

Set `LIVE_AUDITS=1` before the browser suite to include a public GitHub crawl, search, edit, pause and delete journey. The other browser tests use local services. The rollback test intercepts a single create request. API tests use temporary local MongoDB databases and isolated test payments, signed fixtures and an HTTP test provider. Keep external services disconnected in CI. The workflow has no deployment step.

## Deploy to Vercel

FlowPilot deploys `backend` and `frontend` as separate Vercel projects and maintains a dedicated `production` branch. Run:

```sh
npm run deploy
```

See [deploy.md](deploy.md) for full branch promotion, single-app deploy flags (`--backend`, `--frontend`, `--preview`), CI/CD workflow, and post-deploy checks.

## Engineering notes

- [Decisions, scoring and trade-offs](DECISIONS.md)
- [Security and known gaps](SECURITY.md)
- [Architecture, data and API](docs/architecture.md)
- [Vercel and external setup](docs/deployment.md)
- [Checks and walkthrough](docs/verification.md)
- [Repository](https://github.com/Vishnushajip/flowpilot) and [local Swagger UI](http://127.0.0.1:5000/docs/)
