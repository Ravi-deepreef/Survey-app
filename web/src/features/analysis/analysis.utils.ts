// Pure helpers + API types for the W06 AI Analysis panel.

export type Severity = 'info' | 'warning' | 'critical'

export type QualityFlag = { title: string; detail: string; severity: Severity }

export type Analysis = {
  id: number
  survey_id: number
  version_id: number | null
  key_findings: string[]
  patterns: string[]
  quality_flags: QualityFlag[]
  content_md: string
  created_by: { id: number; name: string }
  generated_at: string
}

export type SurveyVersion = {
  id: number
  version_number: number
  version_name: string | null
  response_count: number
}

export type SurveyDetail = {
  id: number
  code: string
  title: string
  versions: SurveyVersion[]
}

/** "just now", "2 min ago", "3 h ago", "1 day ago". `now` is injectable for tests. */
export function relativeTime(iso: string, now: Date = new Date()): string {
  const secs = Math.floor((now.getTime() - new Date(iso).getTime()) / 1000)
  if (secs < 60) return 'just now'
  const mins = Math.floor(secs / 60)
  if (mins < 60) return `${mins} min ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours} h ago`
  const days = Math.floor(hours / 24)
  return `${days} day${days === 1 ? '' : 's'} ago`
}

export type Segment = { text: string; bold: boolean }

// ₹50k, 64.1%, 2×, 1.4x, 248 — but not the digit inside "Q3".
const NUMBER_RE = /(?<![A-Za-z\d.])(₹\s?)?\d+(?:[.,]\d+)*(?:%|×|x\b|k\b|L\b)?/g

/** Split text into plain/bold segments, bolding numbers and percentages. */
export function highlightNumbers(text: string): Segment[] {
  const out: Segment[] = []
  let last = 0
  for (const m of text.matchAll(NUMBER_RE)) {
    const i = m.index ?? 0
    if (i > last) out.push({ text: text.slice(last, i), bold: false })
    out.push({ text: m[0], bold: true })
    last = i + m[0].length
  }
  if (last < text.length) out.push({ text: text.slice(last), bold: false })
  return out
}

const SEVERITY: Record<Severity, { card: string; icon: string; label: string }> = {
  warning: {
    card: 'border-amber-200 bg-amber-50 text-amber-950',
    icon: 'text-amber-600',
    label: 'Warning',
  },
  critical: {
    card: 'border-red-200 bg-red-50 text-red-950',
    icon: 'text-red-600',
    label: 'Critical',
  },
  info: {
    card: 'border-slate-200 bg-slate-50 text-slate-900',
    icon: 'text-slate-500',
    label: 'Info',
  },
}

export function severityStyle(severity: Severity) {
  return SEVERITY[severity] ?? SEVERITY.info
}

/** Responses covered by an analysis: one version's count, or all versions. */
export function totalResponses(survey: SurveyDetail, versionId: number | null): number {
  const versions =
    versionId == null ? survey.versions : survey.versions.filter((v) => v.id === versionId)
  return versions.reduce((n, v) => n + v.response_count, 0)
}

function nameOf(v: SurveyVersion) {
  return v.version_name ?? `v${v.version_number}`
}

/** Version label for the subtitle; for "all versions" use the only one with data. */
export function versionLabel(survey: SurveyDetail, versionId: number | null): string {
  if (versionId != null) {
    const v = survey.versions.find((x) => x.id === versionId)
    return v ? nameOf(v) : ''
  }
  const withData = survey.versions.filter((v) => v.response_count > 0)
  return withData.length === 1 ? nameOf(withData[0]) : 'All versions'
}
