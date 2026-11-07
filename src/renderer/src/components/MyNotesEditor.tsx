import { useEffect, useImperativeHandle, useMemo, useState } from 'react'
import { createDebouncedSaver, type DebouncedSaver } from '../lib/debounced-saver'

const SAVE_DELAY_MS = 800

interface MyNotesEditorProps {
  meetingId: string
  text: string
  onTextChange: (text: string) => void
  ref?: React.Ref<DebouncedSaver>
}

export function MyNotesEditor({
  meetingId,
  text,
  onTextChange,
  ref
}: MyNotesEditorProps): React.JSX.Element {
  const [saveFailed, setSaveFailed] = useState(false)
  const saver = useMemo(
    () =>
      createDebouncedSaver(
        (textToSave) => window.mintAPI.saveMyNotes(meetingId, textToSave),
        SAVE_DELAY_MS,
        () => setSaveFailed(true),
        () => setSaveFailed(false)
      ),
    [meetingId]
  )

  useImperativeHandle(ref, () => saver, [saver])
  useEffect(() => () => void saver.flush().catch(() => {}), [saver])

  return (
    <>
      <textarea
        className="my-notes-textarea"
        aria-label="My notes"
        placeholder="Jot down your own notes…"
        value={text}
        onChange={(event) => {
          onTextChange(event.target.value)
          saver.schedule(event.target.value)
        }}
      />
      <div role="alert" className="my-notes-error">
        {saveFailed && 'Couldn’t save your notes. They’ll be retried when you keep typing.'}
      </div>
    </>
  )
}
