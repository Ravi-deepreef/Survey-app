import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  CircleAlert,
  Clock,
  Copy,
  Info,
  Lightbulb,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  TriangleAlert,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'
import { ApiError, api } from '@/api/client'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  type Analysis,
  type QualityFlag,
  type SurveyDetail,
  highlightNumbers,
  relativeTime,
  severityStyle,
  totalResponses,
  versionLabel,
} from './analysis.utils'

// W06 AI Analysis. Route: /results/:surveyId/analysis

function Highlighted({ text }: { text: string }) {
  return (
    <>
      {highlightNumbers(text).map((s, i) =>
        s.bold ? (
          <strong key={i} className="font-semibold text-slate-900">
            {s.text}
          </strong>
        ) : (
          <span key={i}>{s.text}</span>
        ),
      )}
    </>
  )
}

function SectionTitle({
  icon,
  children,
  tone = 'bg-violet-50 text-violet-600 border-violet-100',
}: {
  icon: ReactNode
  children: ReactNode
  tone?: string
}) {
  return (
    <div className="mb-3 flex items-center gap-3">
      <span className={`flex size-8 items-center justify-center rounded-lg border ${tone}`}>
        {icon}
      </span>
      <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900">
        {children}
      </h3>
    </div>
  )
}

function FlagCard({ flag }: { flag: QualityFlag }) {
  const s = severityStyle(flag.severity)
  const Icon = flag.severity === 'info' ? Info : TriangleAlert
  return (
    <li className={`flex gap-3 rounded-xl border p-4 ${s.card}`}>
      <Icon className={`mt-0.5 size-5 shrink-0 ${s.icon}`} aria-label={s.label} />
      <div>
        <p className="font-semibold">{flag.title}</p>
        <p className="mt-0.5 text-sm opacity-80">{flag.detail}</p>
      </div>
    </li>
  )
}

function ErrorAlert({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800"
    >
      <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
      {message}
    </div>
  )
}

function LoadingSkeleton() {
  return (
    <div className="space-y-4 p-6" aria-label="Loading analysis">
      <Skeleton className="h-5 w-40" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-5/6" />
      <Skeleton className="h-4 w-4/6" />
      <Skeleton className="mt-6 h-24 w-full" />
      <Skeleton className="h-16 w-full" />
    </div>
  )
}

export default function AnalysisPanel() {
  const { surveyId = '' } = useParams()
  const qc = useQueryClient()
  const analysisKey = ['analysis', surveyId]

  const survey = useQuery({
    queryKey: ['survey', surveyId],
    queryFn: () => api<SurveyDetail>(`/surveys/${surveyId}`),
    enabled: !!surveyId,
  })

  const analysis = useQuery({
    queryKey: analysisKey,
    queryFn: async () => {
      try {
        return await api<Analysis>(`/surveys/${surveyId}/analysis`)
      } catch (e) {
        // 404 "No analysis yet" is the empty state, not an error.
        if (e instanceof ApiError && e.status === 404) return null
        throw e
      }
    },
    enabled: !!surveyId,
  })

  const generate = useMutation({
    mutationFn: () =>
      api<Analysis>(`/surveys/${surveyId}/analysis`, {
        method: 'POST',
        body: { version_id: null },
      }),
    onSuccess: (data) => qc.setQueryData(analysisKey, data),
    onError: (e) => toast.error(e.message),
  })

  const data = analysis.data
  const s = survey.data
  const responses = s && data ? totalResponses(s, data.version_id) : undefined
  const subtitle = s
    ? [
        s.title,
        responses !== undefined ? `${responses} responses` : null,
        data ? versionLabel(s, data.version_id) : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : null

  async function copy() {
    if (!data) return
    try {
      await navigator.clipboard.writeText(data.content_md)
      toast.success('Copied')
    } catch {
      toast.error('Could not copy to clipboard')
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <Link
        to={`/results/${surveyId}`}
        aria-label="Back to results"
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden /> Results
      </Link>
      <div className="mb-6">
        {s ? (
          <>
            <span className="rounded-md border bg-slate-50 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
              {s.code}
            </span>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-foreground">
              {s.title}
            </h1>
          </>
        ) : (
          <h1 className="text-3xl font-semibold tracking-tight text-foreground">AI Analysis</h1>
        )}
      </div>

      <section
        aria-labelledby="ai-title"
        className="overflow-hidden rounded-2xl border bg-white shadow-sm"
      >
        <header className="bg-gradient-to-br from-violet-600 via-purple-600 to-fuchsia-600 px-6 py-5 text-white">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl border border-white/30 bg-white/15">
              <Sparkles className="size-5" aria-hidden />
            </span>
            <h2 id="ai-title" className="text-xl font-semibold tracking-tight">
              AI Analysis
            </h2>
          </div>
          {subtitle && <p className="mt-2 text-sm font-medium text-white/90">{subtitle}</p>}
          {data && (
            <span className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-white/15 px-3 py-1 text-xs font-semibold">
              <Clock className="size-3.5" aria-hidden />
              Generated {relativeTime(data.generated_at)}
            </span>
          )}
        </header>

        {analysis.isPending ? (
          <LoadingSkeleton />
        ) : analysis.isError ? (
          <div className="p-6">
            <ErrorAlert message={analysis.error.message} />
          </div>
        ) : !data ? (
          <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
            <h3 className="text-lg font-semibold text-slate-900">No analysis yet</h3>
            <p className="max-w-sm text-sm text-muted-foreground">
              Generate an AI summary of key findings, patterns and data-quality flags from the
              submitted responses.
            </p>
            {generate.isError && <ErrorAlert message={generate.error.message} />}
            <Button
              onClick={() => generate.mutate()}
              disabled={generate.isPending}
              className="mt-2 bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white hover:opacity-90"
            >
              {generate.isPending ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : (
                <Sparkles className="size-4" aria-hidden />
              )}
              Generate analysis
            </Button>
          </div>
        ) : (
          <>
            <div className="space-y-8 p-6">
              {generate.isError && <ErrorAlert message={generate.error.message} />}
              <div>
                <SectionTitle icon={<Lightbulb className="size-4" />}>Key findings</SectionTitle>
                <ul aria-label="Key findings" className="space-y-3">
                  {data.key_findings.map((f, i) => (
                    <li key={i} className="flex gap-3 text-[15px] leading-relaxed text-slate-700">
                      <span className="mt-2.5 size-1.5 shrink-0 rounded-full bg-violet-500" />
                      <span>
                        <Highlighted text={f} />
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {data.patterns.length > 0 && (
                <div>
                  <SectionTitle
                    icon={<TrendingUp className="size-4" />}
                    tone="bg-slate-50 text-slate-600 border-slate-200"
                  >
                    Patterns
                  </SectionTitle>
                  <ul aria-label="Patterns" className="grid gap-3 sm:grid-cols-2">
                    {data.patterns.map((p, i) => (
                      <li
                        key={i}
                        className="rounded-xl border bg-white p-4 text-sm leading-relaxed text-slate-700 shadow-xs"
                      >
                        <Highlighted text={p} />
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div>
                <SectionTitle
                  icon={<ShieldAlert className="size-4" />}
                  tone="bg-amber-50 text-amber-600 border-amber-200"
                >
                  Data-quality flags
                  <span
                    data-testid="flag-count"
                    className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700"
                  >
                    {data.quality_flags.length}
                  </span>
                </SectionTitle>
                {data.quality_flags.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No data-quality issues found.</p>
                ) : (
                  <ul aria-label="Data-quality flags" className="space-y-3">
                    {data.quality_flags.map((f, i) => (
                      <FlagCard key={i} flag={f} />
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <footer className="flex flex-wrap items-center gap-3 border-t px-6 py-4">
              <Button
                variant="outline"
                onClick={() => generate.mutate()}
                disabled={generate.isPending}
              >
                <RefreshCw
                  className={`size-4 ${generate.isPending ? 'animate-spin' : ''}`}
                  aria-hidden
                />
                Regenerate
              </Button>
              <Button variant="outline" onClick={copy}>
                <Copy className="size-4" aria-hidden />
                Copy
              </Button>
              <p className="flex flex-1 items-start gap-1.5 text-xs text-muted-foreground">
                <Sparkles className="mt-0.5 size-3.5 shrink-0 text-violet-500" aria-hidden />
                AI-generated from {responses ?? 'the submitted'} responses. Verify before sharing.
              </p>
            </footer>
          </>
        )}
      </section>
    </div>
  )
}
