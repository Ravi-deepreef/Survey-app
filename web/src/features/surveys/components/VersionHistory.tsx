import { CircleDot, Eye, History, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { cn } from '@/lib/utils'
import type { Survey } from '../types'

const fmt = (iso: string) =>
  new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  survey: Survey
  currentVersionId: number
  onView: (versionId: number) => void
}

/** W04 right panel: versions newest first. */
export function VersionHistory({ open, onOpenChange, survey, currentVersionId, onView }: Props) {
  const versions = [...survey.versions].reverse()
  const responses = survey.versions.reduce((n, v) => n + (v.response_count ?? 0), 0)
  const latestPublished = survey.versions.filter((v) => v.status === 'published').at(-1)

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 sm:max-w-md">
        <SheetHeader className="border-b">
          <SheetTitle className="flex items-center gap-2 text-xl">
            <History className="size-5" aria-hidden /> Version history
          </SheetTitle>
          <SheetDescription>
            <span className="font-semibold text-foreground">{survey.title}</span>
            <br />
            <code className="rounded bg-muted px-1.5 text-xs">{survey.code}</code> ·{' '}
            {survey.versions.length} versions · {responses} responses
          </SheetDescription>
        </SheetHeader>

        <ol className="flex-1 space-y-4 overflow-y-auto p-4">
          {versions.map((v) => {
            const editing = v.id === currentVersionId && v.status === 'draft'
            const active = v.id === latestPublished?.id && survey.status === 'active'
            return (
              <li
                key={v.id}
                className={cn('rounded-2xl border p-4', editing && 'border-primary/40 bg-primary-tint')}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <CircleDot
                    className={cn('size-4', v.status === 'published' ? 'text-success' : 'text-primary')}
                    aria-hidden
                  />
                  <span className="font-semibold">{v.version_name ?? `v${v.version_number} draft`}</span>
                  {v.status === 'draft' && (
                    <span className="rounded-md border bg-card px-2 text-xs">Draft</span>
                  )}
                  {editing && (
                    <span className="rounded-md border border-primary/30 bg-card px-2 text-xs text-primary">
                      Editing now
                    </span>
                  )}
                  {active && (
                    <span className="rounded-md border border-green-200 bg-success-tint px-2 text-xs text-green-700">
                      Active
                    </span>
                  )}
                </div>
                <p className="mt-2 text-sm text-muted-foreground">
                  {v.published_at ? `Published ${fmt(v.published_at)}` : `Created ${fmt(v.created_at)}`} ·{' '}
                  {v.question_count ?? 0} questions
                </p>
                {v.status === 'published' && (
                  <p className="mt-2 text-sm">
                    <b className="text-2xl">{v.response_count ?? 0}</b> responses collected
                  </p>
                )}
                {v.id !== currentVersionId && (
                  <Button variant="outline" size="sm" className="mt-3" onClick={() => onView(v.id)}>
                    <Eye className="size-4" /> View
                  </Button>
                )}
              </li>
            )
          })}
          <li className="px-2 text-sm text-muted-foreground">
            Survey created {fmt(survey.created_at)}
          </li>
        </ol>

        <p className="m-4 flex gap-2 rounded-2xl bg-muted p-4 text-sm text-secondary-foreground">
          <ShieldCheck className="size-4 shrink-0 text-success" aria-hidden />
          Every response stays linked to the exact version it was collected on, so older results remain
          auditable.
        </p>
      </SheetContent>
    </Sheet>
  )
}
