import { AppState } from '@/core/components/feedback'
import { AppButton } from '@/core/components/controls'
export default function Missing() {
  return (
    <main className="center">
      <AppState state="missing">
        <AppButton href="/">Back home</AppButton>
      </AppState>
    </main>
  )
}
