import { describe, expect, it } from 'vitest'
import {
  highlightNumbers,
  relativeTime,
  severityStyle,
  totalResponses,
  versionLabel,
} from './analysis.utils'

describe('relativeTime', () => {
  const now = new Date('2026-11-30T10:47:02Z')
  it('says "just now" under a minute', () => {
    expect(relativeTime('2026-11-30T10:46:40Z', now)).toBe('just now')
  })
  it('counts minutes', () => {
    expect(relativeTime('2026-11-30T10:45:02Z', now)).toBe('2 min ago')
  })
  it('counts hours', () => {
    expect(relativeTime('2026-11-30T07:47:02Z', now)).toBe('3 h ago')
  })
  it('counts days with plural', () => {
    expect(relativeTime('2026-11-29T10:47:02Z', now)).toBe('1 day ago')
    expect(relativeTime('2026-11-27T10:47:02Z', now)).toBe('3 days ago')
  })
  it('treats future times as just now', () => {
    expect(relativeTime('2026-11-30T11:00:00Z', now)).toBe('just now')
  })
})

describe('highlightNumbers', () => {
  it('marks percentages, numbers, ratios and rupee amounts', () => {
    expect(highlightNumbers('64.1% attended; 2× higher above ₹50k in Q3')).toEqual([
      { text: '64.1%', bold: true },
      { text: ' attended; ', bold: false },
      { text: '2×', bold: true },
      { text: ' higher above ', bold: false },
      { text: '₹50k', bold: true },
      { text: ' in Q3', bold: false },
    ])
  })
  it('bolds plain counts', () => {
    expect(highlightNumbers('9 interviews')).toEqual([
      { text: '9', bold: true },
      { text: ' interviews', bold: false },
    ])
  })
  it('returns one plain segment when there are no numbers', () => {
    expect(highlightNumbers('No numbers here')).toEqual([
      { text: 'No numbers here', bold: false },
    ])
  })
})

describe('severityStyle', () => {
  it('maps severities to colour classes', () => {
    expect(severityStyle('warning').card).toMatch(/amber/)
    expect(severityStyle('critical').card).toMatch(/red/)
    expect(severityStyle('info').card).toMatch(/slate/)
  })
})

describe('survey helpers', () => {
  const survey = {
    id: 1,
    code: 'SRV-NAB1',
    title: 'NABARD',
    versions: [
      { id: 1, version_number: 1, version_name: 'v1.0 – initial', response_count: 248 },
      { id: 2, version_number: 2, version_name: null, response_count: 0 },
    ],
  }
  it('sums responses across versions or picks one', () => {
    expect(totalResponses(survey, null)).toBe(248)
    expect(totalResponses(survey, 2)).toBe(0)
  })
  it('labels the version', () => {
    expect(versionLabel(survey, 2)).toBe('v2')
    expect(versionLabel(survey, null)).toBe('v1.0 – initial')
  })
})
