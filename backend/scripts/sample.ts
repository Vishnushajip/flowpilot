import { audit } from '../src/modules/audit/report.js'
import { writeFile, mkdir } from 'node:fs/promises'
await mkdir('../tmp', { recursive: true })
for (const name of ['github.com', 'vercel.com', 'www.npmjs.com', 'www.mozilla.org']) {
  try {
    const result = await audit('https://' + name + '/')
    console.log(name, result.pages.length, result.score, result.scores)
    await writeFile(
      '../tmp/' + name + '.json',
      JSON.stringify({ domain: name, at: new Date(), ...result }, null, 2),
    )
  } catch (e) {
    console.log(name, (e as Error).message)
  }
}
