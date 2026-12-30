# Deploying FlowPilot

FlowPilot uses two separate **Render** Web Services — **`flowpilot-api`** (Express backend) and **`flowpilot`** (Next.js App Router frontend) — defined in [`render.yaml`](render.yaml) on the **`production`** Git branch.

## Branches

| Branch | Purpose |
| --- | --- |
| `main` | Active development & CI checks only (no production deploy) |
| `production` | Production branch — auto-deploys to Render only when pushed here |

## One-Command Deploy (`npm run deploy`)

Run from the repository root:

```sh
# Promote main -> production on GitHub (triggers GitHub Actions CI + Render auto-deploy)
npm run deploy
```

Under the hood, `npm run deploy` runs `scripts/deploy.mjs`, which fetches `origin/main` and `origin/production`, pushes local `main` commits, merges `main` → `production`, and pushes to `origin/production`.

Both Render services watch the **`production`** branch with `autoDeploy: true`, so every push triggers both services automatically.

## Promote `main` to `production` Manually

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
curl -fsS https://flowpilot-api-4lto.onrender.com/health
curl -fsS https://flowpilot-api-4lto.onrender.com/health/ready
curl -i  https://flowpilot-slbe.onrender.com/api/auth/me   # expect HTTP 401 when signed out
```

To register or refresh the QStash 3-minute worker schedule after changing `WORKER_URL`:

```sh
npm --prefix backend run schedule
```

See [README.md](README.md) for local development.
