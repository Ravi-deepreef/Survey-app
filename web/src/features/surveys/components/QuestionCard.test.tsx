import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { nabardQuestions } from '@/test/msw/surveysDb'
import type { Question } from '../types'
import { QuestionCard } from './QuestionCard'

const qs: Question[] = [
  ...nabardQuestions(1),
  { ...nabardQuestions(1)[2], id: 4, position: 4, text: 'Was any loan taken in kind?' },
]

function renderCard(index: number, extra: Partial<Parameters<typeof QuestionCard>[0]> = {}) {
  const onChange = vi.fn()
  render(
    <QuestionCard
      question={qs[index]}
      index={index}
      questions={qs}
      readOnly={false}
      onChange={onChange}
      onRemove={vi.fn()}
      onSelect={vi.fn()}
      {...extra}
    />,
  )
  return { onChange }
}

describe('QuestionCard', () => {
  it('rule question picker lists only questions before this one', () => {
    renderCard(1) // Q2 has a rule on Q1
    const picker = screen.getByLabelText(/rule question/i)
    const labels = [...picker.querySelectorAll('option')].map((o) => o.textContent)
    expect(labels).toEqual([expect.stringMatching(/^Q1/)])
  })

  it('lists Q1 and Q2 for the 3rd question, never itself or later ones', () => {
    const withRule = { ...qs[2], condition: { question_id: 1, operator: 'equals' as const, option_id: 'q1_yes' } }
    render(
      <QuestionCard
        question={withRule}
        index={2}
        questions={[qs[0], qs[1], withRule, qs[3]]}
        readOnly={false}
        onChange={vi.fn()}
        onRemove={vi.fn()}
        onSelect={vi.fn()}
      />,
    )
    const picker = screen.getByLabelText(/rule question/i)
    const labels = [...picker.querySelectorAll('option')].map((o) => o.textContent ?? '')
    expect(labels).toHaveLength(2)
    expect(labels[0]).toMatch(/^Q1/)
    expect(labels[1]).toMatch(/^Q2/)
  })

  it('the first question cannot have a rule', () => {
    renderCard(0)
    expect(screen.queryByRole('button', { name: /add rule/i })).not.toBeInTheDocument()
  })

  it('a dependent question is indented', () => {
    renderCard(1)
    expect(screen.getByTestId('question-card-2')).toHaveAttribute('data-dependent', 'true')
  })

  it('a rule on a multi-choice question uses "includes"', async () => {
    const withRule = { ...qs[2], condition: { question_id: 1, operator: 'equals' as const, option_id: 'q1_yes' } }
    const onChange = vi.fn()
    render(
      <QuestionCard
        question={withRule}
        index={2}
        questions={[qs[0], qs[1], withRule]}
        readOnly={false}
        onChange={onChange}
        onRemove={vi.fn()}
        onSelect={vi.fn()}
      />,
    )
    await userEvent.selectOptions(screen.getByLabelText(/rule question/i), '2')
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        condition: { question_id: 2, operator: 'includes', option_id: 'q2_ngo' },
      }),
    )
  })

  it('read-only cards have disabled inputs and no remove button', () => {
    renderCard(0, { readOnly: true })
    expect(screen.getByLabelText(/question 1 text/i)).toBeDisabled()
    expect(screen.queryByRole('button', { name: /delete question/i })).not.toBeInTheDocument()
  })

  it('shows the "Asked to ~x%" hint on a conditional question when data exists', () => {
    renderCard(1, { hint: 'Asked to ~64% in v1.0' })
    expect(screen.getByText('Asked to ~64% in v1.0')).toBeInTheDocument()
  })

  it('shows no hint without data or without a rule', () => {
    renderCard(1)
    expect(screen.queryByText(/asked to/i)).not.toBeInTheDocument()
  })

  it('hides the hint on a question without a rule', () => {
    renderCard(0, { hint: 'Asked to ~100% in v1.0' })
    expect(screen.queryByText(/asked to/i)).not.toBeInTheDocument()
  })

  it('shows a change tag', () => {
    renderCard(0, { tag: 'Edited in v2' })
    expect(screen.getByText('Edited in v2')).toBeInTheDocument()
  })
})
