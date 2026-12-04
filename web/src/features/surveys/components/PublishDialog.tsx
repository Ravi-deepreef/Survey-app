import { ClipboardList, Lock, Upload } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { changeChip, shortVersionName } from '../builder'
import type { VersionDiff } from '../types'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  questionCount: number
  conditionalCount: number
  onPublish: (versionName: string) => Promise<void>
  /** X6: draft vs latest published. Hidden when missing or nothing was published yet. */
  diff?: VersionDiff | null
}

/** W04 publish dialog: a version name is required; published versions are locked. */
export function PublishDialog({
  open,
  onOpenChange,
  questionCount,
  conditionalCount,
  onPublish,
  diff,
}: Props) {
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) {
      setError('Enter a version name')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await onPublish(trimmed)
      setName('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Publish failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={submit} noValidate>
          <DialogHeader className="flex-row items-start gap-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-xl border bg-primary-tint text-primary">
              <Upload className="size-5" aria-hidden />
            </span>
            <div>
              <DialogTitle className="text-xl">Publish new version</DialogTitle>
              <DialogDescription>Field teams will get this version on their next sync.</DialogDescription>
            </div>
          </DialogHeader>

          <div className="mt-6 space-y-2">
            <Label htmlFor="version-name">Version name</Label>
            <Input
              id="version-name"
              placeholder="v1.1 – added loan section"
              className="h-12 rounded-xl"
              value={name}
              aria-invalid={!!error}
              onChange={(e) => setName(e.target.value)}
            />
            {error ? (
              <p className="text-sm text-destructive">{error}</p>
            ) : (
              <p className="text-sm text-muted-foreground">Shown to surveyors and in Results filters.</p>
            )}
          </div>

          <div className="mt-5 flex items-center gap-3 rounded-xl border bg-muted/50 p-4 text-sm">
            <ClipboardList className="size-5 text-muted-foreground" aria-hidden />
            <span>
              <b>{questionCount} questions</b> · {conditionalCount} conditional
            </span>
          </div>

          {diff?.base_version && (
            <div className="mt-4 rounded-xl border p-4 text-sm" data-testid="publish-diff">
              <p className="font-medium">
                {diff.changes.length
                  ? `Changes since ${shortVersionName(diff.base_version.version_name)}:`
                  : `No changes since ${shortVersionName(diff.base_version.version_name)}`}
              </p>
              {diff.changes.length > 0 && (
                <ul className="mt-2 flex flex-wrap gap-2">
                  {diff.changes.map((c) => (
                    <li
                      key={`${c.change}-${c.position}`}
                      title={c.question_text}
                      className="rounded-lg border bg-muted/50 px-2 py-1 text-xs font-medium"
                    >
                      {changeChip(c)}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="mt-4 flex gap-3 rounded-xl border border-amber-200 bg-warning-tint p-4 text-sm text-amber-700">
            <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
            <p>
              <b>Published versions can’t be edited.</b> To make changes later, create a new draft version.
            </p>
          </div>

          <DialogFooter className="mt-6">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              <Upload className="size-4" />
              {busy ? 'Publishing…' : 'Publish version'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
