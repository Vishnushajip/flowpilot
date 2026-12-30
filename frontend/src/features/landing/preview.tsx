import { ArrowUpRight, CheckCircle2, CalendarDays } from 'lucide-react'
import { AppBadge, AppButton } from '@/core/components/controls'
import { Scores } from '../reports/report'
import report from './sample.json'
export function GithubMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
      <path d="M12 0C5.37 0 0 5.37 0 12a12 12 0 0 0 8.2 11.38c.6.1.82-.26.82-.58v-2.24c-3.34.73-4.04-1.42-4.04-1.42-.55-1.4-1.34-1.77-1.34-1.77-1.09-.74.08-.73.08-.73 1.2.09 1.84 1.24 1.84 1.24 1.07 1.83 2.8 1.3 3.48 1 .1-.78.42-1.3.76-1.6-2.67-.3-5.47-1.34-5.47-5.93 0-1.32.47-2.38 1.23-3.22-.12-.3-.53-1.52.12-3.18 0 0 1-.32 3.3 1.23a11.45 11.45 0 0 1 6 0c2.3-1.55 3.3-1.23 3.3-1.23.65 1.66.24 2.88.12 3.18.77.84 1.23 1.9 1.23 3.22 0 4.6-2.8 5.62-5.48 5.92.43.37.81 1.1.81 2.23v3.3c0 .32.22.69.83.57A12 12 0 0 0 24 12C24 5.37 18.63 0 12 0Z" />
    </svg>
  )
}
export function Preview({ open = false }: { open?: boolean }) {
  return (
    <div className="preview">
      <div className="preview-inner">
        <div className="between preview-top">
          <div className="row">
            <GithubMark />
            <h2>{report.domain}</h2>
            <AppBadge tone="mint">
              <CheckCircle2 />
              Audit complete
            </AppBadge>
          </div>
          <div className="row">
            <p className="row">
              <CalendarDays />
              {new Date(report.at).toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
                timeZone: 'UTC',
              })}
            </p>
            {!open && (
              <AppButton variant="outline" href="/sample">
                View report <ArrowUpRight />
              </AppButton>
            )}
          </div>
        </div>
        <Scores report={report} />
      </div>
    </div>
  )
}
