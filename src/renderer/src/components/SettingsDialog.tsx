import { useEffect, useRef, type ReactNode } from 'react'

interface SettingsDialogProps {
  onClose: () => void
  children: ReactNode
}

// A native modal <dialog> keeps focus inside, closes on Escape and dims the app behind it.
export function SettingsDialog({ onClose, children }: SettingsDialogProps): React.JSX.Element {
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog || dialog.open) return
    dialog.showModal()
    // showModal focuses the first control, the close button; start on the current section instead.
    dialog.querySelector<HTMLElement>('[aria-current="true"]')?.focus()
  }, [])

  return (
    <dialog
      ref={dialogRef}
      className="settings-dialog"
      aria-labelledby="settings-dialog-title"
      onClose={onClose}
      onMouseDown={(event) => {
        // A press on the backdrop lands on the dialog element itself.
        if (event.target === event.currentTarget) dialogRef.current?.close()
      }}
    >
      <header className="settings-dialog-header">
        <h2 id="settings-dialog-title" className="settings-dialog-title">
          Settings
        </h2>
        <button
          type="button"
          className="settings-dialog-close"
          aria-label="Close settings"
          title="Close (Esc)"
          onClick={() => dialogRef.current?.close()}
        />
      </header>
      {children}
    </dialog>
  )
}
