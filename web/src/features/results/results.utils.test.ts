import {
  answerLabel,
  formatDelta,
  formatDuration,
  sectionCounts,
  sourceBadge,
  statusBadge,
  toBarData,
  toDonutData,
} from './results.utils'
import type { QuestionResult } from './results.types'

const q = (over: Partial<QuestionResult> = {}): QuestionResult => ({
  question_id: 1,
  position: 1,
  text: 'Q?',
  type: 'single_choice',
  section: 'Knowledge',
  n_asked: 248,
  n_total: 248,
  condition: null,
  options: [
    { id: 'a', label: 'Yes', count: 159, pct: 64.1 },
    { id: 'b', label: 'No', count: 89, pct: 35.9 },
  ],
  correct_option_id: null,
  pct_correct: null,
  ...over,
})

describe('formatDuration', () => {
  it('formats seconds as "Xm Ys"', () => {
    expect(formatDuration(400)).toBe('6m 40s')
    expect(formatDuration(412)).toBe('6m 52s')
  })
  it('handles under a minute and whole minutes', () => {
    expect(formatDuration(45)).toBe('45s')
    expect(formatDuration(120)).toBe('2m 0s')
  })
  it('returns a dash for null', () => {
    expect(formatDuration(null)).toBe('—')
    expect(formatDuration(undefined)).toBe('—')
  })
})

describe('formatDelta', () => {
  it('formats counts with sign', () => {
    expect(formatDelta(32, 'count')).toEqual({ text: '+32', direction: 'up' })
    expect(formatDelta(-5, 'count')).toEqual({ text: '−5', direction: 'down' })
  })
  it('formats percentage points', () => {
    expect(formatDelta(1.8, 'pts')).toEqual({ text: '+1.8 pts', direction: 'up' })
  })
  it('formats seconds', () => {
    expect(formatDelta(-24, 'seconds')).toEqual({ text: '−24s', direction: 'down' })
  })
  it('handles zero and null', () => {
    expect(formatDelta(0, 'count')).toEqual({ text: '0', direction: 'flat' })
    expect(formatDelta(null, 'count')).toBeNull()
  })
})

describe('toDonutData', () => {
  it('maps options to slices with colors and rounded pct', () => {
    const data = toDonutData(q())
    expect(data).toHaveLength(2)
    expect(data[0]).toMatchObject({ name: 'Yes', value: 159, pct: 64 })
    expect(data[0].fill).toMatch(/^#/)
    expect(data[0].fill).not.toBe(data[1].fill)
  })
  it('marks the correct option', () => {
    const data = toDonutData(q({ correct_option_id: 'b' }))
    expect(data[1].correct).toBe(true)
    expect(data[0].correct).toBe(false)
  })
})

describe('toBarData', () => {
  it('sorts options by count descending and keeps pct', () => {
    const data = toBarData(
      q({
        type: 'multi_choice',
        options: [
          { id: 'x', label: 'NGOs', count: 71, pct: 44.7 },
          { id: 'y', label: 'Banks', count: 88, pct: 55.3 },
        ],
      }),
    )
    expect(data.map((d) => d.label)).toEqual(['Banks', 'NGOs'])
    expect(data[0]).toMatchObject({ count: 88, pct: 55.3, display: '55% · 88' })
  })
})

describe('sourceBadge', () => {
  it('maps answer sources to labels', () => {
    expect(sourceBadge('ai').label).toBe('AI')
    expect(sourceBadge('ai_confirmed').label).toBe('AI-confirmed')
    expect(sourceBadge('manual').label).toBe('Manual')
  })
})

describe('statusBadge', () => {
  it('maps response status to labels', () => {
    expect(statusBadge('submitted').label).toBe('Complete')
    expect(statusBadge('in_progress').label).toBe('In progress')
    expect(statusBadge('weird').label).toBe('weird')
  })
})

describe('sectionCounts', () => {
  it('counts questions per section, preserving order', () => {
    const counts = sectionCounts([
      q({ section: 'A' }),
      q({ section: 'B' }),
      q({ section: 'A' }),
      q({ section: null }),
    ])
    expect(counts).toEqual([
      { section: 'A', count: 2 },
      { section: 'B', count: 1 },
      { section: 'Other', count: 1 },
    ])
  })
})

describe('answerLabel', () => {
  const qs = [
    q({ question_id: 1 }),
    q({
      question_id: 2,
      type: 'multi_choice',
      options: [
        { id: 'n', label: 'NGOs', count: 1, pct: 1 },
        { id: 'k', label: 'Banks', count: 1, pct: 1 },
      ],
    }),
  ]
  it('resolves option ids to labels', () => {
    expect(answerLabel(qs, 1, { option_id: 'a' })).toBe('Yes')
    expect(answerLabel(qs, 2, { option_ids: ['n', 'k'] })).toBe('NGOs, Banks')
  })
  it('falls back to raw values', () => {
    expect(answerLabel(qs, 9, { option_id: 'zz' })).toBe('zz')
    expect(answerLabel(qs, 1, { text: 'hello' })).toBe('hello')
    expect(answerLabel(qs, 1, null)).toBe('—')
  })
})
