import { Job } from '../database/store.js'
import { seal } from '../security/tokens.js'
export async function enqueue(kind: string, ref: string, priority = 0, payload?: string) {
  const id = kind + ':' + ref
  await Job.updateOne({ _id: id }, { $setOnInsert: { kind, ref, priority, payload } }, { upsert: true })
}
export type Letter = { to: string; subject: string; body: string; link?: string }
export async function mail(id: string, letter: Letter) {
  await enqueue('mail', id, 3, await seal('mail', { letter }, 86400000))
}
