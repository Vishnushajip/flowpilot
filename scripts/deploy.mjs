import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const args = new Set(process.argv.slice(2))
const preview = args.has('--preview')
const only = args.has('--backend')
  ? ['backend']
  : args.has('--frontend')
    ? ['frontend']
    : ['backend', 'frontend']

const root = resolve('.')
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx'

function deploy(folder) {
  const linkPath = resolve(root, folder, '.vercel', 'project.json')
  if (!existsSync(linkPath)) {
    console.error(`Missing ${linkPath}. Run "npx vercel link" for ${folder} first.`)
    process.exit(1)
  }
  const { projectId, orgId } = JSON.parse(readFileSync(linkPath, 'utf8'))
  const vercelArgs = ['vercel', ...(preview ? [] : ['--prod']), '--yes']
  console.log(`\n==> Deploying ${folder} (${preview ? 'preview' : 'production'}) to Vercel...`)
  // Run from repo root because Vercel Project Settings already set Root Directory to "backend" / "frontend".
  const result = spawnSync(npx, vercelArgs, {
    cwd: root,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, VERCEL_ORG_ID: orgId, VERCEL_PROJECT_ID: projectId },
  })
  if (result.status !== 0) {
    console.error(`\nDeployment failed for ${folder} (exit ${result.status ?? 1}).`)
    process.exit(result.status ?? 1)
  }
}

for (const target of only) deploy(target)
console.log(`\nDone! Deployed: ${only.join(', ')}`)
