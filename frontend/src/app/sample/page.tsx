import { Brand } from '@/core/components/brand'
import { AppButton } from '@/core/components/controls'
import { Preview } from '@/features/landing/preview'
import sample from '@/features/landing/sample.json'
import { Evidence } from '@/features/reports/report'
export default function Sample() {
  return (
    <main className="content stack">
      <div className="between">
        <Brand />
        <AppButton href="/signup">Get started</AppButton>
      </div>
      <h1>Sample audit</h1>
      <Preview open />
      <Evidence report={sample} />
    </main>
  )
}
