import { nabardQuestions } from '@/test/msw/surveysDb'
import {
  conditionalCount,
  earlierQuestions,
  newQuestion,
  removeQuestion,
  toPayload,
  validateQuestions,
} from './builder'

describe('builder logic', () => {
  const qs = nabardQuestions(1) // ids 1, 2 (depends on 1), 3

  it('earlierQuestions returns only questions before the index', () => {
    expect(earlierQuestions(qs, 0)).toEqual([])
    expect(earlierQuestions(qs, 2).map((q) => q.id)).toEqual([1, 2])
  })

  it('removeQuestion drops rules that pointed at the removed question', () => {
    const left = removeQuestion(qs, 1)
    expect(left.map((q) => q.id)).toEqual([2, 3])
    expect(left[0].condition).toBeNull()
  })

  it('toPayload numbers positions from 1 in list order', () => {
    expect(toPayload([qs[2], qs[0]]).map((q) => q.position)).toEqual([1, 2])
  })

  it('newQuestion uses a negative temp id and one option', () => {
    const q = newQuestion(-1)
    expect(q.id).toBe(-1)
    expect(q.options).toHaveLength(1)
    expect(q.condition).toBeNull()
  })

  it('counts conditional questions', () => {
    expect(conditionalCount(qs)).toBe(1)
  })

  it('validateQuestions reports empty text and option labels', () => {
    expect(validateQuestions(qs)).toBeNull()
    const bad = [{ ...qs[0], text: ' ' }]
    expect(validateQuestions(bad)).toMatch(/Q1.*question text/i)
    const badOpt = [{ ...qs[0], options: [{ id: 'a', label: '' }] }]
    expect(validateQuestions(badOpt)).toMatch(/Q1.*option/i)
  })
})
