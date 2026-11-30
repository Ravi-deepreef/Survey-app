import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ClipboardList, History, Pencil, Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { PageHeader } from '@/components/PageHeader'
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
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { surveysApi } from './api'
import { StatusBadge } from './components/StatusBadge'
import type { SurveyStatus } from './types'

type Tab = 'all' | SurveyStatus
const TABS: { value: Tab; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'draft', label: 'Draft' },
  { value: 'closed', label: 'Closed' },
]

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

// W02
export default function SurveysPage() {
  const [tab, setTab] = useState<Tab>('all')
  const [search, setSearch] = useState('')
  const [creating, setCreating] = useState(false)
  const { data, isLoading, error } = useQuery({ queryKey: ['surveys'], queryFn: surveysApi.list })

  const surveys = data ?? []
  const count = (t: Tab) => (t === 'all' ? surveys.length : surveys.filter((s) => s.status === t).length)
  const q = search.trim().toLowerCase()
  const rows = surveys.filter(
    (s) =>
      (tab === 'all' || s.status === tab) &&
      (!q || s.title.toLowerCase().includes(q) || s.code.toLowerCase().includes(q)),
  )

  return (
    <>
      <PageHeader
        title="Surveys"
        description="Create, version and publish surveys for your field teams."
        actions={
          <Button className="h-12 rounded-[14px] px-5 text-base" onClick={() => setCreating(true)}>
            <Plus className="size-5" /> New survey
          </Button>
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-sm">
          <Search className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            placeholder="Search by title or code"
            className="h-11 rounded-xl bg-card pl-10"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
          <TabsList className="h-11 rounded-xl">
            {TABS.map((t) => (
              <TabsTrigger key={t.value} value={t.value} className="rounded-lg px-3">
                {t.label} <span className="text-muted-foreground">{count(t.value)}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>

      <div className="overflow-hidden rounded-[20px] border bg-card">
        <Table>
          <TableHeader>
            <TableRow className="text-xs tracking-wider uppercase">
              <TableHead className="pl-6">Title</TableHead>
              <TableHead>Code</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Latest version</TableHead>
              <TableHead className="text-right">Responses</TableHead>
              <TableHead className="pr-6">Created</TableHead>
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
                  No surveys found.
                </TableCell>
              </TableRow>
            )}
            {rows.map((s) => {
              const published = s.latest_version?.status === 'published'
              return (
                <TableRow key={s.id}>
                  <TableCell className="py-4 pl-6">
                    <Link to={`/surveys/${s.id}`} className="flex items-center gap-4">
                      <span className="grid size-12 shrink-0 place-items-center rounded-xl border bg-muted text-muted-foreground">
                        {s.status === 'draft' ? <Pencil className="size-5" /> : <ClipboardList className="size-5" />}
                      </span>
                      <span className="font-semibold whitespace-normal text-foreground hover:underline">
                        {s.title}
                      </span>
                    </Link>
                  </TableCell>
                  <TableCell>
                    <code className="rounded-md border bg-muted px-2 py-1 text-xs font-semibold">{s.code}</code>
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={s.status} />
                  </TableCell>
                  <TableCell className="text-secondary-foreground">
                    {published || s.latest_version?.version_name
                      ? s.latest_version?.version_name
                      : <span className="text-muted-foreground">— not published</span>}
                    {s.has_draft && published && (
                      <span className="ml-2 rounded-md border px-1.5 text-xs text-muted-foreground">+ draft</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right font-semibold">{s.response_count}</TableCell>
                  <TableCell className="pr-6 text-secondary-foreground">{fmtDate(s.created_at)}</TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
        <div data-testid="surveys-count" className="border-t px-6 py-4 text-sm text-muted-foreground">
          Showing <b className="text-foreground">{rows.length}</b> of{' '}
          <b className="text-foreground">{surveys.length}</b> surveys
        </div>
      </div>

      <p className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
        <History className="size-4" aria-hidden />
        Published versions are locked. Responses always stay linked to the version they were collected on.
      </p>

      <NewSurveyDialog open={creating} onOpenChange={setCreating} />
    </>
  )
}

function NewSurveyDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [intro, setIntro] = useState('')
  const [error, setError] = useState<string | null>(null)

  const create = useMutation({
    mutationFn: surveysApi.create,
    onSuccess: (s) => {
      qc.invalidateQueries({ queryKey: ['surveys'] })
      onOpenChange(false)
      navigate(`/surveys/${s.id}`)
    },
    onError: (e) => setError(e.message),
  })

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return setError('Enter a title')
    setError(null)
    create.mutate({ title: title.trim(), description: description.trim() || null, intro_script: intro.trim() || null })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={submit} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle className="text-xl">New survey</DialogTitle>
            <DialogDescription>A draft v1 is created. Add questions in the builder, then publish.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="ns-title">Title</Label>
            <Input id="ns-title" value={title} onChange={(e) => setTitle(e.target.value)} aria-invalid={!!error} />
            {error && <p className="text-sm text-destructive">{error}</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="ns-desc">Description</Label>
            <Textarea id="ns-desc" value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="ns-intro">Intro script</Label>
            <Textarea id="ns-intro" value={intro} onChange={(e) => setIntro(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending ? 'Creating…' : 'Create survey'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
