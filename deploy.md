# Deploying FlowPilot

FlowPilot uses two separate Vercel projects — **`backend`** (Express API) and **`frontend`** (Next.js App Router) — plus a separate **`production`** Git branch.

## Branches

| Branch | Purpose |
| --- | --- |
| `main` | Active development & CI checks only (no production deploy) |
| `production` | Production branch — deploys to Vercel only when pushed here |

## Deploy Only From `production` (Vercel Setting)

In **both** Vercel projects (`flowpilot-api-vs` and `flowpilot-vs`):
1. Open **Settings → Git**.
2. Set **Production Branch** to **`production`** (instead of `main`).
3. Save — pushes to `main` will run GitHub Actions CI checks only and will **not** deploy to production until promoted to `production`.

## One-Command Deploy (Backend + Frontend Separately)

Make sure you have authenticated with Vercel once:

```sh
npx vercel login
```

Then run from the repository root:

```sh
# Trigger GitHub Actions CI + Vercel Production deploy (promotes main -> production)
npm run deploy

# Direct Vercel CLI deploy for both backend and frontend
npm run deploy -- --cli

# Deploy only backend (Vercel CLI)
npm run deploy -- --backend

# Deploy only frontend (Vercel CLI)
npm run deploy -- --frontend

# Deploy preview builds instead of production (Vercel CLI)
npm run deploy -- --preview
```

> Under the hood, `npm run deploy` runs `scripts/deploy.mjs`, which promotes `main` → `production` and pushes to `origin/production` (triggering GitHub Actions CI and Vercel's GitHub-linked deployments for both `flowpilot-api-vs` and `flowpilot-vs`). Passing `--cli`, `--backend`, `--frontend`, or `--preview` invokes `npx vercel` directly from the repo root using each folder's `.vercel/project.json`.

## Promote `main` to `production`

```sh
git checkout production
git merge --ff-only main
git push origin production
git checkout main
```

## CI/CD Workflow

GitHub Actions ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs automatically on pushes and pull requests to `main` and `production`:

1. Installs root, `backend`, and `frontend` dependencies.
2. Runs lint, TypeScript checks, and production builds for both apps.
3. Starts an isolated local MongoDB replica set.
4. Runs the full backend test suite (`integration.test.ts`, `redis.test.ts`, `services.test.ts`).
5. Runs Playwright browser journey tests against the built apps.

## Post-Deploy Checks

```sh
curl -fsS https://flowpilot-api-vs.vercel.app/health
curl -fsS https://flowpilot-api-vs.vercel.app/health/ready
curl -i  https://flowpilot-vs.vercel.app/api/auth/me   # expect HTTP 401 when signed out
```

To register or refresh the QStash 3-minute worker schedule after changing `WORKER_URL`:

```sh
npm --prefix backend run schedule
```

See [docs/deployment.md](docs/deployment.md) for Vercel environment variable setup and [README.md](README.md) for local development.
