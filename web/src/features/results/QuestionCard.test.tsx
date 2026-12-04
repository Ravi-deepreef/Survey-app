import { render, screen, within } from '@testing-library/react'
import { QuestionCard } from './QuestionCard'
import type { QuestionResult } from './results.types'

const open: QuestionResult = {
  question_id: 9,
  position: 9,
  text: 'What would help you manage money better?',
  type: 'open_text',
  section: 'Feedback',
  n_asked: 2,
  n_total: 248,
  condition: null,
  options: [],
  correct_option_id: null,
  pct_correct: null,
  text_answers: ['A bank branch closer to the village', 'Training on mobile banking'],
}

describe('results QuestionCard (open_text)', () => {
  it('shows the answer count and the text answers', () => {
    render(<QuestionCard q={open} />)
    const card = screen.getByRole('article', { name: 'Q9' })
    expect(within(card).getByText('Open-ended')).toBeInTheDocument()
    expect(within(card).getByText('2 answers')).toBeInTheDocument()
    const items = within(card).getAllByRole('listitem').map((li) => li.textContent)
    expect(items).toEqual(['A bank branch closer to the village', 'Training on mobile banking'])
  })

  it('shows an empty state when there are no answers', () => {
    render(<QuestionCard q={{ ...open, n_asked: 0, text_answers: [] }} />)
    expect(screen.getByText('No answers yet')).toBeInTheDocument()
  })

  it('does not crash when text_answers is missing', () => {
    render(<QuestionCard q={{ ...open, text_answers: undefined }} />)
    expect(screen.getByText('No answers yet')).toBeInTheDocument()
  })
})
