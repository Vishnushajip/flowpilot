import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
const key = () => randomBytes(32).toString('hex')
function init(folder, keys) {
  const path = folder + '/.env'
  if (!existsSync(path)) {
    let text = readFileSync(path + '.example', 'utf8').replace('LOCAL_PASSWORD', key())
    for (const [name, value] of Object.entries(keys))
      text = text.replace(name + '=', name + '=' + value)
    writeFileSync(path, text, { flag: 'wx', mode: 0o600 })
  }
}
init('backend', { PROXY_SECRET: key(), JWE_ENCRYPTION_KEY: key() })
process.loadEnvFile('backend/.env')
init('frontend', { PROXY_SECRET: process.env.PROXY_SECRET })
