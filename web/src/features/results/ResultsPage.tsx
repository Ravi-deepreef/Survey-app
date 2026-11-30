import { useQuery } from '@tanstack/react-query'
import {
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  ClipboardList,
  Clock,
  Download,
  GitBranch,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { API_URL, api } from '@/api/client'
import { getToken } from '@/auth/tokenStore'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { QuestionCard } from './QuestionCard'
import { ResponsesSection } from './ResponsesSection'
import type { ResultsPayload, SurveyDetail, SurveyListItem } from './results.types'
import { formatDelta, formatDuration, sectionCounts, type Delta } from './results.utils'

// W05 results dashboard. Routes: /results and /results/:surveyId
export default function ResultsPage() {
  const { surveyId } = useParams()
  return surveyId ? <SurveyResults surveyId={surveyId} /> : <SurveyList />
}

function SurveyList() {
  const surveys = useQuery({
    queryKey: ['surveys'],
    queryFn: () => api<SurveyListItem[]>('/surveys'),
  })
  return (
    <div>
      <PageHeader title="Results" description="Pick a survey to see KPIs, charts and responses." />
      {surveys.isError && <ErrorBox message={(surveys.error as Error).message} />}
      {surveys.isPending && (
        <div className="grid gap-3">
          <Skeleton className="h-20 rounded-2xl" />
          <Skeleton className="h-20 rounded-2xl" />
        </div>
      )}
      {surveys.data?.length === 0 && <p className="text-zinc-500">No surveys yet.</p>}
      <ul className="grid gap-3">
        {surveys.data?.map((s) => (
          <li key={s.id}>
            <Link
              to={`/results/${s.id}`}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E4E4E7] bg-white p-5 transition hover:border-indigo-300 hover:shadow-sm"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-zinc-900">{s.title}</span>
                  <CodeChip code={s.code} />
                  <StatusPill status={s.status} />
                </div>
                <p className="mt-1 text-sm text-zinc-500">
                  {s.latest_version?.version_name ?? 'No published version'}
                </p>
              </div>
              <span className="text-sm text-zinc-600">
                <strong className="text-zinc-900">{s.response_count}</strong> responses
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

function SurveyResults({ surveyId }: { surveyId: string }) {
  const [versionId, setVersionId] = useState('all')
  const [section, setSection] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)

  const filters = new URLSearchParams()
  if (versionId !== 'all') filters.set('version_id', versionId)
  const filterQuery = filters.toString()

  const survey = useQuery({
    queryKey: ['survey', surveyId],
    queryFn: () => api<SurveyDetail>(`/surveys/${surveyId}`),
  })
  const results = useQuery({
    queryKey: ['results', surveyId, filterQuery],
    queryFn: () =>
      api<ResultsPayload>(`/surveys/${surveyId}/results${filterQuery ? `?${filterQuery}` : ''}`),
  })

  async function exportCsv() {
    setExporting(true)
    setExportError(null)
    try {
      const token = getToken()
      const res = await fetch(
        `${API_URL}/surveys/${surveyId}/export.csv${filterQuery ? `?${filterQuery}` : ''}`,
        { headers: token ? { Authorization: `Bearer ${token}` } : {} },
      )
      if (!res.ok) throw new Error(`Export failed (${res.status})`)
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${survey.data?.code ?? `survey-${surveyId}`}-responses.csv`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch (e) {
      setExportError((e as Error).message)
    } finally {
      setExporting(false)
    }
  }

  const questions = results.data?.questions ?? []
  const sections = sectionCounts(questions)
  const visible = section ? questions.filter((q) => (q.section ?? 'Other') === section) : questions
  const versions = survey.data?.versions.filter((v) => v.status !== 'draft') ?? []

  return (
    <div>
      <nav className="mb-4 text-sm text-zinc-500">
        <Link to="/results" className="hover:text-zinc-900">
          Results
        </Link>
        <span className="mx-2">/</span>
        <span className="text-zinc-900">{survey.data?.title ?? '…'}</span>
      </nav>

      <div className="flex flex-wrap items-center gap-3">
        {survey.data ? (
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 sm:text-3xl">
            {survey.data.title}
          </h1>
        ) : (
          <Skeleton className="h-9 w-96 max-w-full" />
        )}
        {survey.data && <CodeChip code={survey.data.code} />}
        {survey.data && <StatusPill status={survey.data.status} />}
      </div>
      {survey.isError && <ErrorBox message={(survey.error as Error).message} />}
      <p className="mt-1 text-sm text-zinc-500">
        {questions.length} questions · {results.data?.kpis.total_responses ?? 0} responses
      </p>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Select value={versionId} onValueChange={setVersionId}>
          <SelectTrigger
            className="h-10 min-w-48 rounded-lg border-[#E4E4E7] bg-white"
            aria-label="Version"
          >
            <GitBranch className="size-4 text-zinc-500" />
            <SelectValue placeholder="All versions" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All versions</SelectItem>
            {versions.map((v) => (
              <SelectItem key={v.id} value={String(v.id)}>
                {v.version_name ?? `v${v.version_number}`}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="ml-auto flex flex-wrap items-center gap-3">
          <Button
            variant="outline"
            className="h-10 rounded-lg border-[#E4E4E7] bg-white"
            onClick={exportCsv}
            disabled={exporting}
          >
            <Download /> {exporting ? 'Exporting…' : 'Export CSV'}
          </Button>
          <Link
            to={`/results/${surveyId}/analysis`}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-gradient-to-r from-[#4F46E5] to-[#A855F7] px-4 text-sm font-semibold text-white shadow-[0_4px_14px_rgba(124,58,237,0.35)] transition hover:opacity-95"
          >
            <Sparkles className="size-4" /> AI Analysis
          </Link>
        </div>
      </div>
      {exportError && <ErrorBox message={exportError} />}

      {results.isError ? (
        <ErrorBox message={(results.error as Error).message} />
      ) : results.isPending ? (
        <LoadingSkeleton />
      ) : (
        <>
          <KpiRow data={results.data} />

          <section className="mt-10">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-zinc-900">Question breakdown</h2>
                <p className="text-sm text-zinc-500">
                  Share of respondents per option · {results.data.kpis.total_responses} responses
                </p>
              </div>
              <div className="flex flex-wrap gap-1 rounded-xl bg-zinc-100 p-1 text-sm">
                <Chip active={section === null} onClick={() => setSection(null)}>
                  All questions <span className="text-zinc-400">{questions.length}</span>
                </Chip>
                {sections.map((s) => (
                  <Chip
                    key={s.section}
                    active={section === s.section}
                    onClick={() => setSection(s.section)}
                  >
                    {s.section} <span className="text-zinc-400">{s.count}</span>
                  </Chip>
                ))}
              </div>
            </div>
            {visible.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-[#E4E4E7] p-10 text-center text-zinc-500">
                No questions in this version.
              </p>
            ) : (
              <div className="grid gap-4 lg:grid-cols-3">
                {visible.map((q) => (
                  <QuestionCard key={q.question_id} q={q} />
                ))}
              </div>
            )}
          </section>
        </>
      )}

      <ResponsesSection surveyId={surveyId} filterQuery={filterQuery} questions={questions} />
    </div>
  )
}

function KpiRow({ data }: { data: ResultsPayload }) {
  const k = data.kpis
  const d = k.deltas ?? {}
  const confirmPct = k.total_responses
    ? Math.round((k.surveyor_confirmations / k.total_responses) * 1000) / 10
    : 0
  return (
    <div data-testid="kpi-row" className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
      <Kpi
        label="Total responses"
        value={String(k.total_responses)}
        icon={<ClipboardList />}
        delta={formatDelta(d.total_responses, 'count')}
        deltaNote="this week"
      />
      <Kpi
        label="Completion rate"
        value={`${k.completion_rate}%`}
        icon={<CheckCircle2 />}
        delta={formatDelta(d.completion_rate, 'pts')}
        deltaNote="vs last week"
      />
      <Kpi
        label="Avg duration"
        value={formatDuration(k.avg_duration_seconds)}
        icon={<Clock />}
        delta={formatDelta(d.avg_duration_seconds, 'seconds')}
        deltaNote={(d.avg_duration_seconds ?? 0) < 0 ? 'faster than last week' : 'vs last week'}
        invertGood
      />
      <Kpi
        label="AI-captured answers"
        value={`${k.ai_captured_pct}%`}
        icon={<Sparkles />}
        delta={formatDelta(d.ai_captured_pct, 'pts')}
        deltaNote="captured by voice"
        tone="ai"
      />
      <Kpi
        label="Surveyor confirmations"
        value={String(k.surveyor_confirmations)}
        icon={<ShieldCheck />}
        note={`${confirmPct}% of responses`}
        tone="amber"
      />
    </div>
  )
}

function Kpi({
  label,
  value,
  icon,
  delta,
  deltaNote,
  note,
  tone,
  invertGood,
}: {
  label: string
  value: string
  icon: ReactNode
  delta?: Delta | null
  deltaNote?: string
  note?: string
  tone?: 'ai' | 'amber'
  invertGood?: boolean
}) {
  const good = delta && (invertGood ? delta.direction === 'down' : delta.direction === 'up')
  const deltaColor =
    delta?.direction === 'flat' ? 'text-zinc-500' : good ? 'text-emerald-600' : 'text-red-600'
  return (
    <div
      className={cn(
        'rounded-2xl border border-[#E4E4E7] bg-white p-5',
        tone === 'ai' && 'border-violet-200 bg-gradient-to-b from-violet-50/70 to-white',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className={cn('text-sm text-zinc-600', tone === 'ai' && 'font-medium text-[#7C3AED]')}>
          {label}
        </span>
        <span
          className={cn(
            'grid size-7 shrink-0 place-content-center rounded-lg bg-indigo-50 text-[#4F46E5] [&_svg]:size-4',
            tone === 'ai' && 'bg-gradient-to-br from-[#4F46E5] to-[#A855F7] text-white',
            tone === 'amber' && 'bg-amber-50 text-amber-600',
          )}
        >
          {icon}
        </span>
      </div>
      <div className="mt-2 text-3xl font-semibold tracking-tight text-zinc-900">{value}</div>
      {delta && (
        <p className="mt-1 flex items-center gap-1 text-xs text-zinc-500">
          {delta.direction === 'up' && <ArrowUpRight className={cn('size-3', deltaColor)} />}
          {delta.direction === 'down' && <ArrowDownRight className={cn('size-3', deltaColor)} />}
          <span className={cn('font-medium', deltaColor)}>{delta.text}</span>
          {deltaNote}
        </p>
      )}
      {note && <p className="mt-1 text-xs font-medium text-amber-600">{note}</p>}
    </div>
  )
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'rounded-lg px-3 py-1.5 text-zinc-600 transition hover:text-zinc-900',
        active && 'bg-white font-medium text-zinc-900 shadow-sm',
      )}
    >
      {children}
    </button>
  )
}

function CodeChip({ code }: { code: string }) {
  return (
    <span className="rounded-md border border-[#E4E4E7] bg-zinc-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-zinc-700">
      {code}
    </span>
  )
}

function StatusPill({ status }: { status: string }) {
  const styles: Record<string, string> = {
    active: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    draft: 'border-zinc-200 bg-zinc-50 text-zinc-600',
    closed: 'border-zinc-300 bg-zinc-100 text-zinc-700',
  }
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium capitalize',
        styles[status] ?? styles.draft,
      )}
    >
      <span className="size-1.5 rounded-full bg-current" />
      {status}
    </span>
  )
}

function ErrorBox({ message }: { message: string }) {
  return (
    <p
      role="alert"
      className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
    >
      {message}
    </p>
  )
}

function LoadingSkeleton() {
  return (
    <div aria-busy="true">
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-32 rounded-2xl" />
        ))}
      </div>
      <div className="mt-10 grid gap-4 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-64 rounded-2xl" />
        ))}
      </div>
    </div>
  )
}
