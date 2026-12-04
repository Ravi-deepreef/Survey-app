import { render, screen } from '@testing-library/react'
import { nabardQuestions, openTextQuestion } from '@/test/msw/surveysDb'
import { PhonePreview } from './PhonePreview'

describe('PhonePreview', () => {
  it('shows the options of a choice question', () => {
    render(<PhonePreview questions={nabardQuestions(1)} index={0} />)
    expect(screen.getByText('Select one')).toBeInTheDocument()
    expect(screen.getByText('Yes')).toBeInTheDocument()
  })

  it('shows a text box placeholder for an open_text question', () => {
    render(<PhonePreview questions={[openTextQuestion(1)]} index={0} />)
    expect(screen.getByText('Answer will be typed or spoken')).toBeInTheDocument()
    expect(screen.queryByText('Select one')).not.toBeInTheDocument()
  })
})
