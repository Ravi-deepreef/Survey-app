import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, History, Lock, Mic, Plus, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { surveysApi } from './api'
import {
  cleanRules,
  conditionalCount,
  newQuestion,
  removeQuestion,
  shortVersionName,
  toPayload,
  validateQuestions,
} from './builder'
import { LogicPanel } from './components/LogicPanel'
import { PhonePreview } from './components/PhonePreview'
import { PublishDialog } from './components/PublishDialog'
import { QuestionCard } from './components/QuestionCard'
import { StatusBadge } from './components/StatusBadge'
import { VersionHistory } from './components/VersionHistory'
import type { Question, Survey, Version } from './types'

// W03 builder + W04 publish / version history.
export default function SurveyBuilderPage() {
  const surveyId = Number(useParams().surveyId)
  const [params, setParams] = useSearchParams()

  const surveyQ = useQuery({ queryKey: ['survey', surveyId], queryFn: () => surveysApi.get(surveyId) })
  const survey = surveyQ.data
  // Default: the open draft if there is one, otherwise the newest version.
  const defaultVersion = survey?.versions.find((v) => v.status === 'draft') ?? survey?.versions.at(-1)
  const versionId = Number(params.get('version')) || defaultVersion?.id

  const versionQ = useQuery({
    queryKey: ['version', versionId],
    queryFn: () => surveysApi.getVersion(versionId!),
    enabled: !!versionId,
  })

  if (surveyQ.error || versionQ.error) {
    return <p className="text-destructive">{(surveyQ.error ?? versionQ.error)!.message}</p>
  }
  if (!survey || !versionQ.data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-40 w-full rounded-[20px]" />
        <Skeleton className="h-64 w-full rounded-[20px]" />
      </div>
    )
  }
  return (
    <Builder
      // Remount (fresh local state) when switching version or after publishing.
      key={`${versionQ.data.id}-${versionQ.data.status}`}
      survey={survey}
      version={versionQ.data}
      onOpenVersion={(id) => setParams({ version: String(id) })}
    />
  )
}

function Builder({
  survey,
  version,
  onOpenVersion,
}: {
  survey: Survey
  version: Version
  onOpenVersion: (id: number) => void
}) {
  const qc = useQueryClient()
  const readOnly = version.status === 'published'
  const [meta, setMeta] = useState({
    title: survey.title,
    description: survey.description ?? '',
    intro_script: survey.intro_script ?? '',
  })
  const [questions, setQuestions] = useState<Question[]>(version.questions)
  const [selected, setSelected] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [publishOpen, setPublishOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const tempId = useRef(-1)

  const draft = survey.versions.find((v) => v.status === 'draft')
  const conditional = conditionalCount(questions)

  // X6: hints + diff vs the latest published version. Hidden on error / nothing published.
  const diffQ = useQuery({
    queryKey: ['version-diff', version.id],
    queryFn: () => surveysApi.diff(version.id),
    enabled: !readOnly,
    retry: false,
  })
  const diff = diffQ.data?.base_version ? diffQ.data : null
  const baseName = shortVersionName(diff?.base_version?.version_name)
  const hintFor = (id: number) => {
    const h = diff?.hints.find((x) => x.question_id === id)
    return h ? `Asked to ~${Math.round(h.asked_pct)}% in ${baseName}` : undefined
  }
  const tagFor = (id: number) => {
    const c = diff?.changes.find((x) => x.question_id === id)
    if (!c || c.change === 'removed') return undefined
    return c.change === 'added' ? 'New' : `Edited in v${version.version_number}`
  }

  const edit = (next: Question[]) => {
    setQuestions(cleanRules(next))
    setSaved(false)
  }

  const refresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ['survey', survey.id] }),
      qc.invalidateQueries({ queryKey: ['version', version.id] }),
      qc.invalidateQueries({ queryKey: ['surveys'] }),
    ])

  /** Validate + PATCH meta + PUT questions. Returns false when blocked. */
  const saveDraft = async () => {
    const problem = !meta.title.trim() ? 'Add a survey title.' : validateQuestions(questions)
    if (problem) {
      setError(problem)
      return false
    }
    setError(null)
    await surveysApi.update(survey.id, {
      title: meta.title.trim(),
      description: meta.description.trim() || null,
      intro_script: meta.intro_script.trim() || null,
    })
    const res = await surveysApi.saveQuestions(version.id, toPayload(questions))
    setQuestions(res.questions)
    setSaved(true)
    // Refresh insights in the background; don't hold up save/publish for them.
    void qc.invalidateQueries({ queryKey: ['version-diff', version.id] })
    await qc.invalidateQueries({ queryKey: ['surveys'] })
    return true
  }

  const save = useMutation({ mutationFn: saveDraft, onError: (e) => setError(e.message) })

  const publish = async (name: string) => {
    if (!(await saveDraft())) {
      setPublishOpen(false)
      return
    }
    await surveysApi.publish(version.id, name)
    // A survey needs a published version before it can be active (mobile lists active ones).
    if (survey.status === 'draft') await surveysApi.update(survey.id, { status: 'active' })
    setPublishOpen(false)
    await refresh()
  }

  const newVersion = useMutation({
    mutationFn: () => surveysApi.newVersion(survey.id),
    onSuccess: async (v) => {
      await qc.invalidateQueries({ queryKey: ['survey', survey.id] })
      onOpenVersion(v.id)
    },
    onError: (e) => setError(e.message),
  })

  return (
    <div className="space-y-6">
      {/* Meta card */}
      <section className="rounded-[20px] border bg-card p-6">
        <div className="flex flex-wrap items-start gap-3">
          <h1 className="mr-auto text-2xl font-semibold tracking-tight">{meta.title || 'Untitled survey'}</h1>
          {saved && (
            <span className="flex items-center gap-1 self-center text-sm text-success">
              <Check className="size-4" /> Draft saved
            </span>
          )}
          <Button variant="outline" size="icon" aria-label="Version history" onClick={() => setHistoryOpen(true)}>
            <History className="size-4" />
          </Button>
          {readOnly ? (
            draft && draft.id !== version.id ? (
              <Button onClick={() => onOpenVersion(draft.id)}>Open draft v{draft.version_number}</Button>
            ) : (
              <Button onClick={() => newVersion.mutate()} disabled={newVersion.isPending}>
                <Plus className="size-4" /> New version
              </Button>
            )
          ) : (
            <>
              <Button variant="outline" onClick={() => save.mutate()} disabled={save.isPending}>
                {save.isPending ? 'Saving…' : 'Save draft'}
              </Button>
              <Button onClick={() => setPublishOpen(true)}>
                <Upload className="size-4" /> Publish
              </Button>
            </>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          <span>
            Code <code className="ml-1 rounded-md border bg-muted px-2 py-1 text-xs font-semibold text-foreground">{survey.code}</code>
          </span>
          <StatusBadge status={survey.status} />
          <span className="rounded-lg border px-2 py-1 font-medium text-foreground">
            {readOnly
              ? `Published · ${version.version_name}`
              : `Draft · v${version.version_number}`}
          </span>
          <span>
            {questions.length} questions · {conditional} conditional
          </span>
        </div>

        {readOnly && (
          <p className="mt-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-warning-tint px-4 py-3 text-sm text-amber-700">
            <Lock className="size-4" aria-hidden />
            <span>
              <b>Published versions can’t be edited.</b> Create a new version to make changes.
            </span>
          </p>
        )}
        {error && (
          <p role="alert" className="mt-4 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {error}
          </p>
        )}

        <div className="mt-5 grid gap-4 border-t pt-5 md:grid-cols-2">
          {!readOnly && (
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="sv-title">Title</Label>
              <Input
                id="sv-title"
                value={meta.title}
                onChange={(e) => {
                  setMeta({ ...meta, title: e.target.value })
                  setSaved(false)
                }}
              />
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="sv-desc">Description</Label>
            <Textarea
              id="sv-desc"
              disabled={readOnly}
              value={meta.description}
              onChange={(e) => {
                setMeta({ ...meta, description: e.target.value })
                setSaved(false)
              }}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="sv-intro" className="flex justify-between">
              Intro script
              <span className="flex items-center gap-1 font-normal text-muted-foreground">
                <Mic className="size-3.5" aria-hidden /> Read aloud before Q1
              </span>
            </Label>
            <Textarea
              id="sv-intro"
              disabled={readOnly}
              value={meta.intro_script}
              onChange={(e) => {
                setMeta({ ...meta, intro_script: e.target.value })
                setSaved(false)
              }}
            />
          </div>
        </div>
      </section>

      {/* Questions + preview */}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-4">
          {questions.map((q, i) => (
            <QuestionCard
              key={q.id}
              question={q}
              index={i}
              questions={questions}
              readOnly={readOnly}
              selected={selected === i}
              hint={hintFor(q.id)}
              tag={tagFor(q.id)}
              onSelect={() => setSelected(i)}
              onChange={(nq) => edit(questions.map((x) => (x.id === q.id ? nq : x)))}
              onRemove={() => {
                edit(removeQuestion(questions, q.id))
                setSelected(Math.max(0, Math.min(selected, questions.length - 2)))
              }}
            />
          ))}
          {questions.length === 0 && (
            <p className="rounded-[20px] border border-dashed p-8 text-center text-muted-foreground">
              No questions yet.
            </p>
          )}
          {!readOnly && (
            <button
              type="button"
              className="flex w-full items-center justify-center gap-2 rounded-[20px] border border-dashed bg-card py-5 font-medium hover:bg-muted"
              onClick={() => {
                edit([...questions, newQuestion(tempId.current--)])
                setSelected(questions.length)
              }}
            >
              <Plus className="size-5" /> Add question
            </button>
          )}
        </div>

        <aside className="space-y-6 xl:sticky xl:top-6">
          <PhonePreview questions={questions} index={Math.min(selected, questions.length - 1)} />
          <LogicPanel questions={questions} />
        </aside>
      </div>

      <PublishDialog
        open={publishOpen}
        onOpenChange={setPublishOpen}
        questionCount={questions.length}
        conditionalCount={conditional}
        onPublish={publish}
        diff={diff}
      />
      <VersionHistory
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        survey={survey}
        currentVersionId={version.id}
        onView={(id) => {
          setHistoryOpen(false)
          onOpenVersion(id)
        }}
      />
    </div>
  )
}
