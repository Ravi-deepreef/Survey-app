import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PublishDialog } from './PublishDialog'

function setup() {
  const onPublish = vi.fn().mockResolvedValue(undefined)
  render(
    <PublishDialog
      open
      onOpenChange={vi.fn()}
      questionCount={8}
      conditionalCount={4}
      onPublish={onPublish}
    />,
  )
  return { onPublish, user: userEvent.setup() }
}

describe('PublishDialog (W04)', () => {
  it('requires a version name', async () => {
    const { onPublish, user } = setup()
    await user.click(screen.getByRole('button', { name: /^publish/i }))
    expect(await screen.findByText(/enter a version name/i)).toBeInTheDocument()
    expect(onPublish).not.toHaveBeenCalled()
  })

  it('publishes with the trimmed name', async () => {
    const { onPublish, user } = setup()
    await user.type(screen.getByLabelText(/version name/i), '  v1.1 – added loan section ')
    await user.click(screen.getByRole('button', { name: /^publish/i }))
    expect(onPublish).toHaveBeenCalledWith('v1.1 – added loan section')
  })

  it('shows the summary and the immutability note', () => {
    setup()
    expect(screen.getByText(/8 questions/i)).toBeInTheDocument()
    expect(screen.getByText(/published versions can.t be edited/i)).toBeInTheDocument()
  })
})
