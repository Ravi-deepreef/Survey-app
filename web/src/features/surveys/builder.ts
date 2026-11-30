import type { Question } from './types'

/** Pure helpers for the builder (no React), unit-tested in builder.test.ts. */

export const optionId = () => `opt_${Math.random().toString(36).slice(2, 8)}`

export function newQuestion(tempId: number): Question {
  return {
    id: tempId,
    position: 0,
    text: '',
    type: 'single_choice',
    required: true,
    options: [{ id: optionId(), label: 'Option 1' }],
    condition: null,
    help_text: null,
    section: null,
    correct_option_id: null,
  }
}

/** Questions a rule on questions[index] may depend on: only earlier ones. */
export const earlierQuestions = (questions: Question[], index: number) =>
  questions.slice(0, index)

/** Remove a question and drop any rule that depended on it. */
export function removeQuestion(questions: Question[], id: number): Question[] {
  return questions
    .filter((q) => q.id !== id)
    .map((q) => (q.condition?.question_id === id ? { ...q, condition: null } : q))
}

/** Drop rules whose question/option no longer exists or is not earlier. */
export function cleanRules(questions: Question[]): Question[] {
  return questions.map((q, i) => {
    if (!q.condition) return q
    const target = earlierQuestions(questions, i).find((e) => e.id === q.condition!.question_id)
    const ok = target?.options.some((o) => o.id === q.condition!.option_id)
    return ok ? q : { ...q, condition: null }
  })
}

export const toPayload = (questions: Question[]): Question[] =>
  questions.map((q, i) => ({ ...q, position: i + 1 }))

export const conditionalCount = (questions: Question[]) =>
  questions.filter((q) => q.condition).length

/** First problem found, or null when the list can be saved. */
export function validateQuestions(questions: Question[]): string | null {
  for (const [i, q] of questions.entries()) {
    const n = `Q${i + 1}`
    if (!q.text.trim()) return `${n}: add the question text.`
    if (q.options.length === 0) return `${n}: add at least one option.`
    if (q.options.some((o) => !o.label.trim())) return `${n}: an option is empty.`
  }
  return null
}
