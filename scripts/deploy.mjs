import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'

const args = new Set(process.argv.slice(2))
const preview = args.has('--preview')
const only = args.has('--backend')
  ? ['backend']
  : args.has('--frontend')
    ? ['frontend']
    : ['backend', 'frontend']

const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx'

function deploy(folder) {
  const cwd = resolve(folder)
  const vercelArgs = ['vercel', ...(preview ? [] : ['--prod']), '--yes']
  console.log(`\n==> Deploying ${folder} (${preview ? 'preview' : 'production'}) to Vercel...`)
  const result = spawnSync(npx, vercelArgs, { cwd, stdio: 'inherit', shell: process.platform === 'win32' })
  if (result.status !== 0) {
    console.error(`\nDeployment failed for ${folder} (exit ${result.status ?? 1}).`)
    process.exit(result.status ?? 1)
  }
}

for (const target of only) deploy(target)
console.log(`\nDone! Deployed: ${only.join(', ')}`)
