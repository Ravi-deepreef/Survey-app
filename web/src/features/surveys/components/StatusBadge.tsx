import { Lock } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { SurveyStatus } from '../types'

const STYLE: Record<SurveyStatus, string> = {
  active: 'border-green-200 bg-success-tint text-green-700',
  draft: 'border-border bg-muted text-secondary-foreground',
  closed: 'border-border bg-muted text-secondary-foreground',
}

export function StatusBadge({ status }: { status: SurveyStatus }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-sm font-medium',
        STYLE[status],
      )}
    >
      {status === 'closed' ? (
        <Lock className="size-3.5" aria-hidden />
      ) : (
        <span
          className={cn('size-1.5 rounded-full', status === 'active' ? 'bg-success' : 'bg-muted-foreground')}
          aria-hidden
        />
      )}
      {status[0].toUpperCase() + status.slice(1)}
    </span>
  )
}
