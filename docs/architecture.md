# Application map

The browser loads App Router pages and talks to `/api/*` on the same origin. The Next.js route handler sets the private proxy header and forwards to Express under `/v1/*`. The server rejects requests that lack the proxy secret. Webhooks and signed worker deliveries have separate authentication and never pass through this route.

## Frontend

- `frontend/src/core/theme` defines colors, Google fonts, spacing and surface tokens. CSS consumes variables from the root layout.
- `core/components` contains the only implementations of text, password and search fields, dropdowns, buttons, switches, dialogs, badges, cards, pagination, loaders and feedback states. A Remotion composition animates the paper plane. Reduced motion switches to a static mark.
- `core/hooks` manages queries, polling, rollback, pagination and search. The service client coordinates session refresh. The Zustand store keeps notifications separate from cached business records.
- `features` contains shared authentication, website editing, report rendering, billing and the captured landing-page sample. Public pages render on the server where possible. Account-specific data loads only after authorization.

## Persistence

MongoDB indexes email, owner and canonical URL, site scheduling, run history, challenge uniqueness and job availability. TTL indexes clean up challenges, sessions, job receipts and counters. Transactions use the Mongoose transaction context, so the connection must support replica-set transactions. Accounts contain no expanding lists of websites, sessions or runs.

. migrations live under `backend/prisma/migrations`. Payment stores integer amounts and identifiers. Event records unique gateway deliveries and local lifecycle transitions. Subscription is the authoritative financial entitlement with a monotonic revision. Reconciliation retries pending projections. The Express module reuses a Prisma client and a bounded MongoDB connection pool across warm requests.

## API reference

Use browser paths below. For local Swagger UI open [the Express docs](http://127.0.0.1:5000/docs/). The docs describe the proxy paths. Use the app origin for authenticated calls. Include cookies, JSON, the browser Origin and `X-FlowPilot: 1` for writes. No bearer token is returned in a JSON response.

| Method             | Path under /api                   | Purpose                                                                         |
| ------------------ | --------------------------------- | ------------------------------------------------------------------------------- |
| POST               | /auth/signup, /auth/login         | Name on registration, email and password. Returns profile and encrypted cookies |
| GET                | /auth/me, /auth/sessions          | Profile, plan rules and active sessions                                         |
| POST               | /auth/refresh, /auth/logout       | Rotate both cookies or revoke the current session                               |
| DELETE             | /auth/sessions/{id}               | Revoke one session or pass all                                                  |
| POST               | /auth/forgot, /auth/reset         | Request reset by email, or submit token and new password                        |
| POST               | /auth/resend, /auth/verify        | Request a new message or consume its token                                      |
| GET, POST          | /sites                            | List or add a public URL with minutes set to 1440, 60 or 15                     |
| GET, PATCH, DELETE | /sites/{id}                       | Read history, edit URL or interval, set paused or delete data                   |
| GET                | /sites/{id}/runs/{run}            | Read one owned report with AI status and suggestions                            |
| GET                | /billing                          | Paginated orders. Administrators may supply all=1                               |
| POST               | /billing/orders, /billing/verify  | Create a Pro or Business order and validate the Razorpay callback               |
| POST               | /billing/cancel, /billing/dismiss | End the term or dismiss the current unpaid order                                |
| POST               | /billing/refund                   | Administrator full refund using the internal payment ID                         |
| GET, PATCH         | /admin/users, /admin/users/{id}   | Search accounts or change disabled status                                       |
| GET, POST          | /admin/jobs, /admin/retry         | Inspect failures or retry a failed job by ID                                    |

Lists accept one-based `page` and return ten rows at a time. Website and user searches accept `q`. Errors include `message`, `code` and a request ID from Express. The client retries transient queries only. A 401 can trigger one refresh. A 403 reports a permission or plan problem.

The public backend routes are `GET /health`, `POST /webhooks/razorpay` and `POST /jobs/tick`. The latter two require provider signatures.
