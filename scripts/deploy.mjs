import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const args = new Set(process.argv.slice(2))
const preview = args.has('--preview')
const singleBackend = args.has('--backend')
const singleFrontend = args.has('--frontend')
const forceCli = args.has('--cli') || preview || singleBackend || singleFrontend
const only = singleBackend
  ? ['backend']
  : singleFrontend
    ? ['frontend']
    : ['backend', 'frontend']

const root = resolve('.')
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx'

function run(cmd, cmdArgs, options = {}) {
  const result = spawnSync(cmd, cmdArgs, {
    cwd: root,
    stdio: options.capture ? 'pipe' : 'inherit',
    encoding: 'utf8',
    shell: process.platform === 'win32' && cmd.endsWith('.cmd'),
    env: options.env ?? process.env,
  })
  if (result.status !== 0 && !options.allowFail) {
    if (options.capture && result.stderr) console.error(result.stderr.trim())
    console.error(`\nCommand failed: ${cmd} ${cmdArgs.join(' ')} (exit ${result.status ?? 1})`)
    process.exit(result.status ?? 1)
  }
  return result
}

function deployViaGitHub() {
  const startBranch = run('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { capture: true }).stdout.trim()
  if (!startBranch || startBranch === 'HEAD') {
    console.error('Detached HEAD detected. Switch to "main" before running npm run deploy.')
    process.exit(1)
  }

  console.log('\n==> Fetching latest GitHub branches (main, production)...')
  run('git', ['fetch', 'origin', 'main', 'production'])

  const localMain = run('git', ['rev-parse', 'main'], { capture: true }).stdout.trim()
  const originMain = run('git', ['rev-parse', 'origin/main'], { capture: true }).stdout.trim()
  if (localMain !== originMain) {
    console.log('\n==> Pushing local main commits to origin/main...')
    run('git', ['push', 'origin', 'main'])
  }

  console.log('\n==> Promoting main -> production to trigger GitHub Actions CI & Render auto-deploy...')
  try {
    run('git', ['checkout', '-B', 'production', 'origin/production'])
    const ff = run('git', ['merge', '--ff-only', 'main'], { allowFail: true })
    if (ff.status !== 0) {
      run('git', ['merge', '--no-edit', 'main'])
    }
    run('git', ['push', 'origin', 'production'])
  } finally {
    if (startBranch !== 'production') {
      run('git', ['checkout', startBranch], { allowFail: true })
    }
  }

  console.log('\nDone! Pushed to origin/production.')
  console.log('GitHub Actions CI & Render production deployments for flowpilot-api and flowpilot have been triggered.')
  console.log('Track runs: https://github.com/Vishnushajip/flowpilot/actions')
}

function deployViaVercelCli(folder) {
  const linkPath = resolve(root, folder, '.vercel', 'project.json')
  if (!existsSync(linkPath)) {
    console.error(`Missing ${linkPath}. Run "npx vercel link" for ${folder} first.`)
    process.exit(1)
  }
  const { projectId, orgId } = JSON.parse(readFileSync(linkPath, 'utf8'))
  const vercelArgs = ['vercel', ...(preview ? [] : ['--prod']), '--yes']
  console.log(`\n==> Deploying ${folder} (${preview ? 'preview' : 'production'}) via Vercel CLI...`)
  // Run from repo root because Vercel Project Settings already set Root Directory to "backend" / "frontend".
  run(npx, vercelArgs, {
    env: { ...process.env, VERCEL_ORG_ID: orgId, VERCEL_PROJECT_ID: projectId },
  })
}

if (!forceCli) {
  deployViaGitHub()
} else {
  for (const target of only) deployViaVercelCli(target)
  console.log(`\nDone! Deployed via Vercel CLI: ${only.join(', ')}`)
}
