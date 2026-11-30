import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Mic } from 'lucide-react'
import { useState } from 'react'
import { api } from '@/api/client'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { cn } from '@/lib/utils'
import type { QuestionResult, ResponseDetail, ResponsesPage } from './results.types'
import {
  answerLabel,
  formatDateTime,
  formatDuration,
  initials,
  sourceBadge,
  statusBadge,
} from './results.utils'

const PAGE_SIZE = 25

export function ResponsesSection({
  surveyId,
  filterQuery,
  questions,
}: {
  surveyId: string
  filterQuery: string
  questions: QuestionResult[]
}) {
  const [page, setPage] = useState(1)
  const [openId, setOpenId] = useState<number | null>(null)

  const qs = new URLSearchParams(filterQuery)
  qs.set('page', String(page))
  qs.set('page_size', String(PAGE_SIZE))
  const responses = useQuery({
    queryKey: ['results', surveyId, 'responses', qs.toString()],
    queryFn: () => api<ResponsesPage>(`/surveys/${surveyId}/responses?${qs.toString()}`),
  })

  const total = responses.data?.total ?? 0
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const items = responses.data?.items ?? []
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1
  const to = (page - 1) * PAGE_SIZE + items.length

  return (
    <section className="mt-10">
      <div className="mb-3 flex items-center gap-3">
        <h2 className="text-lg font-semibold text-zinc-900">Responses</h2>
        <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-600">
          {total} total
        </span>
      </div>

      <div className="overflow-hidden rounded-2xl border border-[#E4E4E7] bg-white">
        {responses.isError ? (
          <p role="alert" className="p-6 text-sm text-red-600">
            {(responses.error as Error).message}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="text-xs uppercase tracking-wide">
                  <TableHead>Respondent</TableHead>
                  <TableHead>Mobile</TableHead>
                  <TableHead>Surveyor</TableHead>
                  <TableHead>Ver.</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>AI %</TableHead>
                  <TableHead>Submitted</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {responses.isPending &&
                  Array.from({ length: 5 }).map((_, i) => (
                    <TableRow key={i}>
                      <TableCell colSpan={7}>
                        <Skeleton className="h-6 w-full" />
                      </TableCell>
                    </TableRow>
                  ))}
                {!responses.isPending && items.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="py-10 text-center text-zinc-500">
                      No responses yet.
                    </TableCell>
                  </TableRow>
                )}
                {items.map((r) => {
                  const st = statusBadge(r.status)
                  return (
                    <TableRow
                      key={r.id}
                      className={cn(
                        'cursor-pointer',
                        openId === r.id && 'bg-indigo-50/60 shadow-[inset_3px_0_0_#4F46E5]',
                      )}
                      tabIndex={0}
                      onClick={() => setOpenId(r.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') setOpenId(r.id)
                      }}
                    >
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span className="grid size-7 place-content-center rounded-full bg-indigo-50 text-[11px] font-semibold text-[#4F46E5]">
                            {initials(r.respondent_name)}
                          </span>
                          <span className="font-medium text-zinc-900">{r.respondent_name}</span>
                        </div>
                      </TableCell>
                      <TableCell className="tabular-nums text-zinc-600">
                        {r.respondent_mobile}
                      </TableCell>
                      <TableCell className="text-zinc-700">{r.surveyor?.name ?? '—'}</TableCell>
                      <TableCell>
                        <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] text-zinc-700">
                          {r.version_name?.split(' ')[0] ?? `#${r.version_id}`}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span
                          className={cn(
                            'rounded-md border px-2 py-0.5 text-xs font-medium',
                            st.className,
                          )}
                        >
                          {st.label}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-10 rounded-full bg-zinc-100">
                            <div
                              className="h-1.5 rounded-full bg-[#4F46E5]"
                              style={{ width: `${r.ai_pct ?? 0}%` }}
                            />
                          </div>
                          <span className="tabular-nums text-zinc-700">
                            {r.ai_pct === null ? '—' : `${Math.round(r.ai_pct)}%`}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-zinc-600">
                        {formatDateTime(r.submitted_at)}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        )}
        <div className="flex items-center justify-between border-t border-[#E4E4E7] px-4 py-3 text-sm text-zinc-600">
          <span>
            Showing{' '}
            <strong className="text-zinc-900">
              {from}–{to}
            </strong>{' '}
            of {total}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Previous page"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              <ChevronLeft />
            </Button>
            <span>
              Page {page} of {pages}
            </span>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Next page"
              disabled={page >= pages}
              onClick={() => setPage((p) => p + 1)}
            >
              <ChevronRight />
            </Button>
          </div>
        </div>
      </div>

      <Sheet open={openId !== null} onOpenChange={(o) => !o && setOpenId(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          {openId !== null && <ResponseDrawer id={openId} questions={questions} />}
        </SheetContent>
      </Sheet>
    </section>
  )
}

function ResponseDrawer({ id, questions }: { id: number; questions: QuestionResult[] }) {
  const detail = useQuery({
    queryKey: ['response', id],
    queryFn: () => api<ResponseDetail>(`/responses/${id}`),
  })
  const d = detail.data

  if (detail.isError) {
    return (
      <>
        <SheetHeader>
          <SheetTitle>Response</SheetTitle>
        </SheetHeader>
        <p role="alert" className="px-4 text-sm text-red-600">
          {(detail.error as Error).message}
        </p>
      </>
    )
  }
  if (!d) {
    return (
      <>
        <SheetHeader>
          <SheetTitle>Loading response…</SheetTitle>
          <SheetDescription className="sr-only">Loading</SheetDescription>
        </SheetHeader>
        <div className="space-y-3 px-4">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      </>
    )
  }

  const st = statusBadge(d.status)
  const aiCount = d.answers.filter((a) => a.source !== 'manual').length
  const aiPct = d.answers.length ? Math.round((aiCount / d.answers.length) * 100) : 0
  const duration =
    d.started_at && d.submitted_at
      ? (new Date(d.submitted_at).getTime() - new Date(d.started_at).getTime()) / 1000
      : null

  return (
    <>
      <SheetHeader>
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-content-center rounded-full bg-[#4F46E5] text-sm font-semibold text-white">
            {initials(d.respondent_name)}
          </span>
          <div>
            <SheetTitle>{d.respondent_name}</SheetTitle>
            <SheetDescription>
              {d.public_id} · {d.respondent_mobile}
            </SheetDescription>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap gap-2 text-xs">
          <span className={cn('rounded-md border px-2 py-0.5 font-medium', st.className)}>
            {st.label}
          </span>
          <span className="rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-medium text-[#4F46E5]">
            ✨ {aiPct}% AI-captured
          </span>
          <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-zinc-700">
            {d.answers.length} answered
          </span>
        </div>
      </SheetHeader>

      <dl className="mx-4 grid grid-cols-2 gap-3 rounded-xl border border-[#E4E4E7] bg-zinc-50 p-4 text-sm">
        <div>
          <dt className="text-xs text-zinc-500">Surveyor</dt>
          <dd className="font-medium text-zinc-900">{d.surveyor?.name ?? '—'}</dd>
        </div>
        <div>
          <dt className="text-xs text-zinc-500">Version</dt>
          <dd className="font-medium text-zinc-900">{d.version_name ?? `#${d.version_id}`}</dd>
        </div>
        <div>
          <dt className="text-xs text-zinc-500">Submitted</dt>
          <dd className="font-medium text-zinc-900">{formatDateTime(d.submitted_at)}</dd>
        </div>
        <div>
          <dt className="text-xs text-zinc-500">Duration</dt>
          <dd className="font-medium text-zinc-900">{formatDuration(duration)}</dd>
        </div>
      </dl>

      <ol className="space-y-4 px-4 pb-6">
        {d.answers.map((a) => {
          const q = questions.find((x) => x.question_id === a.question_id)
          const src = sourceBadge(a.source)
          return (
            <li key={a.question_id} className="border-t border-[#E4E4E7] pt-4">
              <p className="text-xs text-zinc-500">
                Q{q?.position ?? a.question_id} {q?.text}
              </p>
              <div className="mt-1 flex items-start justify-between gap-2">
                <p className="font-semibold text-zinc-900">
                  {answerLabel(questions, a.question_id, a.value)}
                </p>
                <span
                  className={cn(
                    'shrink-0 rounded-md border px-2 py-0.5 text-xs font-medium',
                    src.className,
                  )}
                >
                  {src.label}
                </span>
              </div>
              {a.transcript && (
                <p className="mt-2 flex items-center gap-2 rounded-lg bg-zinc-50 px-3 py-2 text-sm italic text-zinc-700">
                  <Mic className="size-3.5 shrink-0 text-zinc-400" />“{a.transcript}”
                </p>
              )}
              {a.source === 'ai_confirmed' && (
                <p className="mt-1 text-xs text-amber-700">
                  Low confidence
                  {a.confidence !== null && ` (${Math.round(a.confidence * 100)}%)`} — confirmed by
                  surveyor on site
                </p>
              )}
            </li>
          )
        })}
      </ol>
    </>
  )
}
