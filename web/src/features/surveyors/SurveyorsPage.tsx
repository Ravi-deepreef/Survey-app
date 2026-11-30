import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, KeyRound, ListChecks, Plus, RefreshCw, Search, UserPlus, X } from 'lucide-react'
import { useState } from 'react'
import { PageHeader } from '@/components/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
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
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { surveysApi } from '@/features/surveys/api'
import type { SurveyListItem } from '@/features/surveys/types'
import { surveyorsApi } from './api'
import type { AccessRequest, Surveyor } from './types'
import { generatePassword, initials, timeAgo, validateSurveyor, type SurveyorErrors } from './utils'

const useSurveys = () => useQuery({ queryKey: ['surveys'], queryFn: surveysApi.list })

// W07
export default function SurveyorsPage() {
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Surveyor | null>(null)
  const [resetting, setResetting] = useState<Surveyor | null>(null)
  const requests = useQuery({ queryKey: ['access-requests'], queryFn: surveyorsApi.listRequests })
  const pending = (requests.data ?? []).filter((r) => r.status === 'pending').length

  return (
    <>
      <PageHeader
        title="Surveyors"
        description="Manage field team accounts and their survey assignments."
        actions={
          <Button className="h-12 rounded-[14px] px-5 text-base" onClick={() => setAdding(true)}>
            <Plus className="size-5" /> Add surveyor
          </Button>
        }
      />
      <Tabs defaultValue="surveyors">
        <TabsList className="mb-5 h-11 rounded-xl">
          <TabsTrigger value="surveyors" className="rounded-lg px-3">Surveyors</TabsTrigger>
          <TabsTrigger value="requests" className="rounded-lg px-3">
            Requests {pending > 0 && <span className="text-muted-foreground">{pending}</span>}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="surveyors">
          <SurveyorsTable onEdit={setEditing} onReset={setResetting} />
        </TabsContent>
        <TabsContent value="requests">
          <RequestsTable
            requests={requests.data ?? []}
            isLoading={requests.isLoading}
            error={requests.error}
          />
        </TabsContent>
      </Tabs>

      <AddSurveyorDialog open={adding} onOpenChange={setAdding} />
      {editing && <AssignmentsDialog surveyor={editing} onClose={() => setEditing(null)} />}
      {resetting && <ResetPasswordDialog surveyor={resetting} onClose={() => setResetting(null)} />}
    </>
  )
}

function SurveyorsTable({
  onEdit,
  onReset,
}: {
  onEdit: (s: Surveyor) => void
  onReset: (s: Surveyor) => void
}) {
  const [search, setSearch] = useState('')
  const { data, isLoading, error } = useQuery({ queryKey: ['users'], queryFn: surveyorsApi.list })
  const surveys = useSurveys().data ?? []
  const codeOf = new Map(surveys.map((s) => [s.id, s.code]))

  const all = (data ?? []).filter((u) => u.role === 'surveyor')
  const q = search.trim().toLowerCase()
  const rows = all.filter(
    (u) =>
      !q ||
      u.name.toLowerCase().includes(q) ||
      u.username.includes(q) ||
      (u.region ?? '').toLowerCase().includes(q),
  )
  const total = all.reduce((n, u) => n + u.response_count, 0)
  const max = Math.max(1, ...all.map((u) => u.response_count))
  const [now] = useState(() => Date.now())

  return (
    <div className="overflow-hidden rounded-[20px] border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
        <div className="relative w-full max-w-sm">
          <Search className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            placeholder="Search surveyors"
            className="h-11 rounded-xl bg-card pl-10"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <span data-testid="surveyors-count" className="text-sm text-muted-foreground">
          {all.length} surveyors · {total} responses
        </span>
      </div>
      <Table>
        <TableHeader>
          <TableRow className="text-xs tracking-wider uppercase">
            <TableHead className="pl-6">Name</TableHead>
            <TableHead>Username</TableHead>
            <TableHead>Assigned surveys</TableHead>
            <TableHead>Responses collected</TableHead>
            <TableHead>Last active</TableHead>
            <TableHead className="pr-6 text-right">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {isLoading &&
            [0, 1, 2].map((i) => (
              <TableRow key={i}>
                <TableCell colSpan={6} className="px-6">
                  <Skeleton className="h-10 w-full" />
                </TableCell>
              </TableRow>
            ))}
          {error && (
            <TableRow>
              <TableCell colSpan={6} className="px-6 py-8 text-center text-destructive">
                {error.message}
              </TableCell>
            </TableRow>
          )}
          {!isLoading && !error && rows.length === 0 && (
            <TableRow>
              <TableCell colSpan={6} className="px-6 py-10 text-center text-muted-foreground">
                No surveyors found.
              </TableCell>
            </TableRow>
          )}
          {rows.map((u) => {
            const recent = u.last_active_at && now - Date.parse(u.last_active_at) < 30 * 60_000
            return (
              <TableRow key={u.id}>
                <TableCell className="py-4 pl-6">
                  <div className="flex items-center gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                      {initials(u.name)}
                    </span>
                    <div>
                      <div className="font-semibold text-foreground">{u.name}</div>
                      <div className="text-sm text-muted-foreground">
                        Field surveyor{u.region ? ` · ${u.region}` : ''}
                      </div>
                    </div>
                  </div>
                </TableCell>
                <TableCell>
                  <code className="text-sm">{u.username}</code>
                  {u.must_change_password && (
                    <Badge variant="outline" className="ml-2">Temp password</Badge>
                  )}
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {u.survey_ids.length === 0 && <span className="text-muted-foreground">None</span>}
                    {u.survey_ids.map((id) => (
                      <code key={id} className="rounded-md border bg-muted px-2 py-0.5 text-xs font-semibold">
                        {codeOf.get(id) ?? `#${id}`}
                      </code>
                    ))}
                  </div>
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-3">
                    <span className="w-10 font-semibold">{u.response_count}</span>
                    <span className="h-1.5 w-24 overflow-hidden rounded-full bg-muted">
                      <span
                        className="block h-full rounded-full bg-primary"
                        style={{ width: `${(u.response_count / max) * 100}%` }}
                      />
                    </span>
                  </div>
                </TableCell>
                <TableCell className="text-secondary-foreground">
                  <span className="flex items-center gap-2">
                    <span className={`size-2 rounded-full ${recent ? 'bg-green-600' : 'bg-muted-foreground/40'}`} />
                    {timeAgo(u.last_active_at, now)}
                  </span>
                </TableCell>
                <TableCell className="pr-6 text-right">
                  <Button variant="ghost" size="icon" aria-label={`Edit assignments for ${u.name}`} title="Edit assignments" onClick={() => onEdit(u)}>
                    <ListChecks />
                  </Button>
                  <Button variant="ghost" size="icon" aria-label={`Reset password for ${u.name}`} title="Reset password" onClick={() => onReset(u)}>
                    <KeyRound />
                  </Button>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      <div className="flex justify-between border-t px-6 py-4 text-sm text-muted-foreground">
        <span>
          Showing {rows.length} of {all.length}
        </span>
        <span>Surveyors sign in on the Survey-app mobile app.</span>
      </div>
    </div>
  )
}

function SurveyPicker({
  surveys,
  value,
  onChange,
  idPrefix,
}: {
  surveys: SurveyListItem[]
  value: number[]
  onChange: (ids: number[]) => void
  idPrefix: string
}) {
  if (surveys.length === 0) return <p className="text-sm text-muted-foreground">No surveys yet.</p>
  return (
    <div className="max-h-48 space-y-2 overflow-y-auto rounded-xl border p-3">
      {surveys.map((s) => {
        const id = `${idPrefix}-${s.id}`
        const checked = value.includes(s.id)
        return (
          <div key={s.id} className="flex items-center gap-3">
            <Checkbox
              id={id}
              checked={checked}
              onCheckedChange={(c) =>
                onChange(c ? [...value, s.id] : value.filter((x) => x !== s.id))
              }
            />
            <Label htmlFor={id} className="font-normal">
              <code className="text-xs font-semibold text-primary">{s.code}</code> {s.title}
            </Label>
          </div>
        )
      })}
    </div>
  )
}

const FieldError = ({ msg }: { msg?: string }) =>
  msg ? <p className="text-sm text-destructive">{msg}</p> : null

function AddSurveyorDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient()
  const surveys = useSurveys().data ?? []
  const empty = { name: '', username: '', password: '', region: '' }
  const [form, setForm] = useState(empty)
  const [surveyIds, setSurveyIds] = useState<number[]>([])
  const [mustChange, setMustChange] = useState(true)
  const [showPw, setShowPw] = useState(false)
  const [errors, setErrors] = useState<SurveyorErrors>({})
  const [serverError, setServerError] = useState<string | null>(null)

  const close = (o: boolean) => {
    if (!o) {
      setForm(empty)
      setSurveyIds([])
      setMustChange(true)
      setErrors({})
      setServerError(null)
    }
    onOpenChange(o)
  }

  const create = useMutation({
    mutationFn: surveyorsApi.create,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['users'] })
      close(false)
    },
    onError: (e) => setServerError(e.message),
  })

  const set = (k: keyof typeof empty) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }))

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const errs = validateSurveyor(form)
    setErrors(errs)
    if (Object.keys(errs).length) return
    setServerError(null)
    create.mutate({
      name: form.name.trim(),
      username: form.username.trim(),
      password: form.password,
      region: form.region.trim() || null,
      survey_ids: surveyIds,
      must_change_password: mustChange,
    })
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={submit} noValidate className="space-y-4">
          <DialogHeader>
            <span className="mb-2 grid size-12 place-items-center rounded-xl border bg-primary/10 text-primary">
              <UserPlus className="size-5" />
            </span>
            <DialogTitle className="text-xl">Add surveyor</DialogTitle>
            <DialogDescription>They'll sign in to the mobile app with these credentials.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="as-name">Full name</Label>
            <Input id="as-name" value={form.name} onChange={set('name')} aria-invalid={!!errors.name} />
            <FieldError msg={errors.name} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="as-username">Username</Label>
            <Input id="as-username" className="font-mono" value={form.username} onChange={set('username')} aria-invalid={!!errors.username} />
            {errors.username ? <FieldError msg={errors.username} /> : <p className="text-xs text-muted-foreground">Lowercase, no spaces</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="as-password">Temporary password</Label>
            <div className="flex gap-2">
              <Input
                id="as-password"
                type={showPw ? 'text' : 'password'}
                value={form.password}
                onChange={set('password')}
                aria-invalid={!!errors.password}
              />
              <Button type="button" variant="outline" onClick={() => setShowPw((s) => !s)}>
                {showPw ? 'Hide' : 'Show'}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setForm((f) => ({ ...f, password: generatePassword() }))
                  setShowPw(true)
                }}
              >
                <RefreshCw /> Generate
              </Button>
            </div>
            <FieldError msg={errors.password} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="as-region">Region</Label>
            <Input id="as-region" placeholder="e.g. Khordha" value={form.region} onChange={set('region')} />
          </div>
          <div className="space-y-2">
            <span className="text-sm font-medium">Assign surveys</span>
            <SurveyPicker surveys={surveys} value={surveyIds} onChange={setSurveyIds} idPrefix="as-survey" />
          </div>
          <div className="flex items-center justify-between gap-4 rounded-xl border p-4">
            <div>
              <Label htmlFor="as-must-change">Require password change on first sign-in</Label>
              <p className="text-sm text-muted-foreground">Recommended for shared or temporary passwords.</p>
            </div>
            <Switch id="as-must-change" checked={mustChange} onCheckedChange={setMustChange} />
          </div>
          <FieldError msg={serverError ?? undefined} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => close(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending ? 'Adding…' : 'Add surveyor'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function AssignmentsDialog({ surveyor, onClose }: { surveyor: Surveyor; onClose: () => void }) {
  const qc = useQueryClient()
  const surveys = useSurveys().data ?? []
  const [ids, setIds] = useState(surveyor.survey_ids)
  const save = useMutation({
    mutationFn: () => surveyorsApi.setAssignments(surveyor.id, ids),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['users'] })
      onClose()
    },
  })
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-xl">Edit assignments</DialogTitle>
          <DialogDescription>Surveys {surveyor.name} can collect responses for.</DialogDescription>
        </DialogHeader>
        <SurveyPicker surveys={surveys} value={ids} onChange={setIds} idPrefix="ea-survey" />
        {save.error && <FieldError msg={save.error.message} />}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending}>
            {save.isPending ? 'Saving…' : 'Save'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ResetPasswordDialog({ surveyor, onClose }: { surveyor: Surveyor; onClose: () => void }) {
  const qc = useQueryClient()
  const reset = useMutation({
    mutationFn: () => surveyorsApi.resetPassword(surveyor.id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['users'] }),
  })
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-xl">Reset password</DialogTitle>
          <DialogDescription>
            {reset.data
              ? `Share this temporary password with ${surveyor.name}. It is shown only once.`
              : `Generate a new temporary password for ${surveyor.name}. They must change it on next sign-in.`}
          </DialogDescription>
        </DialogHeader>
        {reset.data && (
          <code className="block rounded-xl border bg-muted px-4 py-3 text-center font-mono text-lg font-semibold select-all">
            {reset.data.temporary_password}
          </code>
        )}
        {reset.error && <FieldError msg={reset.error.message} />}
        <DialogFooter>
          {reset.data ? (
            <Button onClick={onClose}>Done</Button>
          ) : (
            <>
              <Button variant="outline" onClick={onClose}>Cancel</Button>
              <Button onClick={() => reset.mutate()} disabled={reset.isPending}>
                {reset.isPending ? 'Resetting…' : 'Reset password'}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const STATUS_STYLE: Record<AccessRequest['status'], string> = {
  pending: 'border-amber-300 bg-amber-50 text-amber-800',
  approved: 'border-green-300 bg-green-50 text-green-800',
  rejected: 'border-red-300 bg-red-50 text-red-800',
}

function RequestsTable({
  requests,
  isLoading,
  error,
}: {
  requests: AccessRequest[]
  isLoading: boolean
  error: Error | null
}) {
  const qc = useQueryClient()
  const decide = useMutation({
    mutationFn: ({ id, status }: { id: number; status: 'approved' | 'rejected' }) =>
      surveyorsApi.decideRequest(id, status),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['access-requests'] }),
  })

  return (
    <div className="overflow-hidden rounded-[20px] border bg-card">
      <Table>
        <TableHeader>
          <TableRow className="text-xs tracking-wider uppercase">
            <TableHead className="pl-6">Name</TableHead>
            <TableHead>Email</TableHead>
            <TableHead>Note</TableHead>
            <TableHead>Requested</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="pr-6 text-right">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {isLoading && (
            <TableRow>
              <TableCell colSpan={6} className="px-6">
                <Skeleton className="h-10 w-full" />
              </TableCell>
            </TableRow>
          )}
          {error && (
            <TableRow>
              <TableCell colSpan={6} className="px-6 py-8 text-center text-destructive">
                {error.message}
              </TableCell>
            </TableRow>
          )}
          {!isLoading && !error && requests.length === 0 && (
            <TableRow>
              <TableCell colSpan={6} className="px-6 py-10 text-center text-muted-foreground">
                No access requests.
              </TableCell>
            </TableRow>
          )}
          {requests.map((r) => (
            <TableRow key={r.id}>
              <TableCell className="py-4 pl-6 font-semibold">{r.name}</TableCell>
              <TableCell className="text-secondary-foreground">{r.email}</TableCell>
              <TableCell className="max-w-xs whitespace-normal text-muted-foreground">{r.note ?? '—'}</TableCell>
              <TableCell className="text-secondary-foreground">{timeAgo(r.created_at)}</TableCell>
              <TableCell>
                <Badge variant="outline" className={`capitalize ${STATUS_STYLE[r.status]}`}>
                  {r.status}
                </Badge>
              </TableCell>
              <TableCell className="pr-6 text-right">
                {r.status === 'pending' && (
                  <div className="flex justify-end gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={decide.isPending}
                      onClick={() => decide.mutate({ id: r.id, status: 'rejected' })}
                    >
                      <X /> Reject
                    </Button>
                    <Button
                      size="sm"
                      disabled={decide.isPending}
                      onClick={() => decide.mutate({ id: r.id, status: 'approved' })}
                    >
                      <Check /> Approve
                    </Button>
                  </div>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {decide.error && <p className="border-t px-6 py-3 text-sm text-destructive">{decide.error.message}</p>}
      <p className="border-t px-6 py-4 text-sm text-muted-foreground">
        Approving marks the request approved. Then add the person with “Add surveyor”.
      </p>
    </div>
  )
}
