import type { AnswerValue, QuestionResult } from './results.types'

/** Chart series: indigo/violet family (mockup W05). */
export const SERIES_COLORS = ['#4F46E5', '#A1A1AA', '#8B5CF6', '#F97316', '#6366F1', '#C4B5FD', '#312E81']
export const PRIMARY = '#4F46E5'
export const AMBER = '#D97706'

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || Number.isNaN(seconds)) return '—'
  const s = Math.round(seconds)
  const m = Math.floor(s / 60)
  const r = s % 60
  return m === 0 ? `${r}s` : `${m}m ${r}s`
}

export type Delta = { text: string; direction: 'up' | 'down' | 'flat' }

export function formatDelta(
  value: number | null | undefined,
  kind: 'count' | 'pts' | 'seconds',
): Delta | null {
  if (value === null || value === undefined) return null
  if (value === 0) return { text: '0', direction: 'flat' }
  const abs = Math.abs(value)
  const num = kind === 'pts' ? String(Math.round(abs * 10) / 10) : String(Math.round(abs))
  const suffix = kind === 'pts' ? ' pts' : kind === 'seconds' ? 's' : ''
  const sign = value > 0 ? '+' : '−'
  return { text: `${sign}${num}${suffix}`, direction: value > 0 ? 'up' : 'down' }
}

export type DonutSlice = {
  name: string
  value: number
  pct: number
  fill: string
  correct: boolean
}

export function toDonutData(q: QuestionResult): DonutSlice[] {
  return q.options.map((o, i) => ({
    name: o.label,
    value: o.count,
    pct: Math.round(o.pct),
    fill: SERIES_COLORS[i % SERIES_COLORS.length],
    correct: q.correct_option_id === o.id,
  }))
}

export type BarRow = {
  id: string
  label: string
  count: number
  pct: number
  display: string
  correct: boolean
}

export function toBarData(q: QuestionResult): BarRow[] {
  return [...q.options]
    .sort((a, b) => b.count - a.count)
    .map((o) => ({
      id: o.id,
      label: o.label,
      count: o.count,
      pct: o.pct,
      display: `${Math.round(o.pct)}% · ${o.count}`,
      correct: q.correct_option_id === o.id,
    }))
}

export type BadgeStyle = { label: string; className: string }

export function sourceBadge(source: string): BadgeStyle {
  switch (source) {
    case 'ai':
      return { label: 'AI', className: 'border-indigo-200 bg-indigo-50 text-indigo-700' }
    case 'ai_confirmed':
      return { label: 'AI-confirmed', className: 'border-amber-200 bg-amber-50 text-amber-700' }
    case 'manual':
      return { label: 'Manual', className: 'border-zinc-200 bg-zinc-50 text-zinc-700' }
    default:
      return { label: source, className: 'border-zinc-200 bg-zinc-50 text-zinc-700' }
  }
}

export function statusBadge(status: string): BadgeStyle {
  switch (status) {
    case 'submitted':
      return { label: 'Complete', className: 'border-emerald-200 bg-emerald-50 text-emerald-700' }
    case 'in_progress':
      return { label: 'In progress', className: 'border-amber-200 bg-amber-50 text-amber-700' }
    case 'abandoned':
      return { label: 'Abandoned', className: 'border-zinc-200 bg-zinc-50 text-zinc-600' }
    default:
      return { label: status, className: 'border-zinc-200 bg-zinc-50 text-zinc-700' }
  }
}

export function sectionCounts(questions: QuestionResult[]): { section: string; count: number }[] {
  const map = new Map<string, number>()
  for (const q of questions) {
    const key = q.section ?? 'Other'
    map.set(key, (map.get(key) ?? 0) + 1)
  }
  return [...map.entries()].map(([section, count]) => ({ section, count }))
}

/** Human label for an answer value using the options known from /results. */
export function answerLabel(
  questions: QuestionResult[],
  questionId: number,
  value: AnswerValue,
): string {
  if (!value) return '—'
  const q = questions.find((x) => x.question_id === questionId)
  const label = (id: string) => q?.options.find((o) => o.id === id)?.label ?? id
  if (typeof value.option_id === 'string') return label(value.option_id)
  if (Array.isArray(value.option_ids)) return value.option_ids.map(label).join(', ')
  if (typeof value.text === 'string') return value.text
  if (typeof value.number === 'number') return String(value.number)
  const first = Object.values(value)[0]
  return first === undefined || first === null ? '—' : String(first)
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('')
}
