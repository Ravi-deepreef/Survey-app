import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { VersionDiff } from '../types'
import { PublishDialog } from './PublishDialog'

function setup(diff?: VersionDiff | null) {
  const onPublish = vi.fn().mockResolvedValue(undefined)
  render(
    <PublishDialog
      open
      onOpenChange={vi.fn()}
      questionCount={8}
      conditionalCount={4}
      onPublish={onPublish}
      diff={diff}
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

  it('renders the "Changes since" diff list', () => {
    setup({
      draft_version_id: 2,
      base_version: { id: 1, version_name: 'v1.0 – initial' },
      summary: { added: 1, edited: 1, removed: 1, options_added: 2, options_removed: 0 },
      changes: [
        { position: 5, change: 'edited', question_id: 15, question_text: 'x', fields: ['text'], added_options: [], removed_options: [] },
        { position: 6, change: 'options_added', question_id: 16, question_text: 'y', fields: ['options'], added_options: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], removed_options: [] },
        { position: 9, change: 'added', question_id: 19, question_text: 'z', fields: [], added_options: [], removed_options: [] },
        { position: 10, change: 'removed', question_id: null, question_text: 'w', fields: [], added_options: [], removed_options: [] },
      ],
      hints: [],
    })
    expect(screen.getByText(/changes since v1\.0/i)).toBeInTheDocument()
    expect(screen.getByText('Edited Q5')).toBeInTheDocument()
    expect(screen.getByText('Q6 +2 options')).toBeInTheDocument()
    expect(screen.getByText('New Q9')).toBeInTheDocument()
    expect(screen.getByText('Removed Q10')).toBeInTheDocument()
  })

  it('hides the diff when there is no published version', () => {
    setup({
      draft_version_id: 4,
      base_version: null,
      summary: { added: 2, edited: 0, removed: 0, options_added: 0, options_removed: 0 },
      changes: [],
      hints: [],
    })
    expect(screen.queryByText(/changes since/i)).not.toBeInTheDocument()
  })
})
