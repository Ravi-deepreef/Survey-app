import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Building2, CheckCircle2, CircleAlert, Loader2, Sparkles } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { SETTINGS_KEY, saveSettings, useWorkspaceSettings } from './settings.api'
import {
  type SettingsErrors,
  type SettingsForm,
  type WorkspaceSettings,
  changedFields,
  formatThreshold,
  parseThreshold,
  toForm,
  validateSettings,
} from './settings.utils'

// Settings page. Owned by Ravi (X5). Route: /settings
// Admin password change lives in the auth feature (/auth/change-password).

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
    <div className="space-y-6" aria-label="Loading settings">
      {[0, 1].map((i) => (
        <div key={i} className="space-y-4 rounded-2xl border bg-card p-6">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-4 w-64" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>
      ))}
    </div>
  )
}

function Field({
  id,
  label,
  error,
  hint,
  children,
}: {
  id: string
  label: string
  error?: string
  hint?: string
  children: ReactNode
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="text-sm text-muted-foreground">
            {hint}
          </p>
        )
      )}
    </div>
  )
}

function SectionCard({
  icon,
  title,
  description,
  children,
}: {
  icon: ReactNode
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <Card className="rounded-2xl">
      <CardHeader className="flex flex-row items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-indigo-100 bg-indigo-50 text-indigo-600">
          {icon}
        </span>
        <div className="space-y-1">
          <CardTitle className="text-base">{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">{children}</CardContent>
    </Card>
  )
}

function SettingsFormView({ saved }: { saved: WorkspaceSettings }) {
  const qc = useQueryClient()
  const [form, setForm] = useState<SettingsForm>(() => toForm(saved))
  const [errors, setErrors] = useState<SettingsErrors>({})
  const [justSaved, setJustSaved] = useState(false)

  const save = useMutation({
    mutationFn: saveSettings,
    onSuccess: (data) => {
      qc.setQueryData(SETTINGS_KEY, data)
      setForm(toForm(data))
      setJustSaved(true)
      toast.success('Settings saved')
    },
  })

  const body = changedFields(saved, form)
  const dirty = Object.keys(body).length > 0

  function set(field: keyof SettingsForm, value: string) {
    setForm((f) => ({ ...f, [field]: value }))
    setErrors((e) => ({ ...e, [field]: undefined }))
    setJustSaved(false)
    if (save.isError) save.reset()
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    const found = validateSettings(form)
    setErrors(found)
    if (Object.keys(found).length > 0 || !dirty) return
    save.mutate(body)
  }

  const threshold = parseThreshold(form.confidence_threshold)
  const sliderValue =
    threshold !== null && threshold >= 0 && threshold <= 1
      ? threshold
      : saved.confidence_threshold

  const textInput = (field: keyof SettingsForm, id: string) => ({
    id,
    value: form[field],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => set(field, e.target.value),
    'aria-invalid': errors[field] ? true : undefined,
    'aria-describedby': errors[field] ? `${id}-error` : undefined,
  })

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      <SectionCard
        icon={<Building2 className="size-4" aria-hidden />}
        title="Workspace"
        description="Shown in the sidebar workspace label."
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="workspace-name" label="Workspace name" error={errors.workspace_name}>
            <Input {...textInput('workspace_name', 'workspace-name')} />
          </Field>
          <Field id="workspace-region" label="Region" error={errors.workspace_region}>
            <Input {...textInput('workspace_region', 'workspace-region')} />
          </Field>
        </div>
      </SectionCard>

      <SectionCard
        icon={<Sparkles className="size-4" aria-hidden />}
        title="AI"
        description="Gemini model and the confidence needed to accept a spoken answer."
      >
        <Field
          id="gemini-model"
          label="Gemini model"
          error={errors.gemini_model}
          hint="Used for answer interpretation and AI analysis."
        >
          <Input {...textInput('gemini_model', 'gemini-model')} className="font-mono" />
        </Field>
        <Field
          id="confidence-threshold"
          label="Confidence threshold"
          error={errors.confidence_threshold}
          hint="Answers below this confidence are re-asked, then confirmed by the surveyor"
        >
          <div className="flex items-center gap-4">
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              aria-label="Confidence threshold slider"
              value={sliderValue}
              onChange={(e) => set('confidence_threshold', e.target.value)}
              className="h-2 flex-1 cursor-pointer accent-indigo-600"
            />
            <Input
              id="confidence-threshold"
              type="number"
              min={0}
              max={1}
              step={0.01}
              inputMode="decimal"
              className="w-24 text-right tabular-nums"
              value={form.confidence_threshold}
              onChange={(e) => set('confidence_threshold', e.target.value)}
              aria-invalid={errors.confidence_threshold ? true : undefined}
              aria-describedby={
                errors.confidence_threshold
                  ? 'confidence-threshold-error'
                  : 'confidence-threshold-hint'
              }
            />
          </div>
        </Field>
        <p className="text-xs text-muted-foreground">
          Saved: {formatThreshold(saved.confidence_threshold)} · default 0.70
        </p>
      </SectionCard>

      {save.isError && <ErrorAlert message={save.error.message} />}

      <div className="flex items-center justify-end gap-3">
        {justSaved && (
          <p role="status" className="flex items-center gap-1.5 text-sm text-emerald-700">
            <CheckCircle2 className="size-4" aria-hidden />
            Settings saved
          </p>
        )}
        <Button type="submit" disabled={!dirty || save.isPending}>
          {save.isPending && <Loader2 className="size-4 animate-spin" aria-hidden />}
          Save changes
        </Button>
      </div>
    </form>
  )
}

export default function SettingsPage() {
  const settings = useWorkspaceSettings()
  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Settings"
        description="Workspace, AI model and confidence threshold."
      />
      {settings.isPending ? (
        <LoadingSkeleton />
      ) : settings.isError ? (
        <ErrorAlert message={settings.error.message} />
      ) : (
        <SettingsFormView saved={settings.data} />
      )}
    </div>
  )
}
