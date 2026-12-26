import { useState } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { Modal } from '../components/ui/Overlay'

function ModalHarness() {
  const [open, setOpen] = useState(false)

  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open dialog
      </button>
      <Modal open={open} title="Accessible dialog" onClose={() => setOpen(false)}>
        <button type="button">First action</button>
        <button type="button">Last action</button>
      </Modal>
    </>
  )
}

describe('shared dialog accessibility', () => {
  it('traps keyboard focus and restores it when the dialog closes', async () => {
    const user = userEvent.setup()
    render(<ModalHarness />)

    const opener = screen.getByRole('button', { name: 'Open dialog' })
    await user.click(opener)

    const closeButton = screen.getByRole('button', { name: 'Close' })
    const lastAction = screen.getByRole('button', { name: 'Last action' })
    await waitFor(() => expect(closeButton).toHaveFocus())

    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true })
    expect(lastAction).toHaveFocus()

    fireEvent.keyDown(window, { key: 'Tab' })
    expect(closeButton).toHaveFocus()

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await waitFor(() => expect(opener).toHaveFocus())
  })
})
