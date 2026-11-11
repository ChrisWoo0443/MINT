import { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createDebouncedSaver, type DebouncedSaver } from '../lib/debounced-saver'
import {
  appendLines,
  mergeWithPrevious,
  pasteLines,
  splitLine,
  wovenForLines,
  type LineEdit
} from '../lib/note-lines'
import { noteLinesFromText, noteLinesToText, type WovenLine } from '../../../shared/woven-notes'

const SAVE_DELAY_MS = 800

export interface NoteLinesHandle extends DebouncedSaver {
  appendLines(newLines: string[]): void
}

interface NoteLinesEditorProps {
  meetingId: string
  text: string
  onTextChange: (text: string) => void
  woven?: WovenLine[]
  ref?: React.Ref<NoteLinesHandle>
}

export function NoteLinesEditor({
  meetingId,
  text,
  onTextChange,
  woven,
  ref
}: NoteLinesEditorProps): React.JSX.Element {
  const [saveFailed, setSaveFailed] = useState(false)
  // The line array is the source of truth once loaded; `text` only seeds it per meeting.
  const [lines, setLines] = useState(() => noteLinesFromText(text))
  // Roving tabindex: only the last focused line is in the tab order; ↑/↓ move between lines.
  const [focusedIndex, setFocusedIndex] = useState(0)
  const [linesMeetingId, setLinesMeetingId] = useState(meetingId)
  if (linesMeetingId !== meetingId) {
    setLinesMeetingId(meetingId)
    setLines(noteLinesFromText(text))
    setFocusedIndex(0)
  }
  const inputRefs = useRef<(HTMLTextAreaElement | null)[]>([])
  const pendingFocusRef = useRef<LineEdit['focus'] | null>(null)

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

  const commitLines = (nextLines: string[]): void => {
    const nextText = noteLinesToText(nextLines)
    setLines(nextLines)
    if (nextText === noteLinesToText(lines)) return
    onTextChange(nextText)
    saver.schedule(nextText)
  }

  const applyEdit = (edit: LineEdit): void => {
    pendingFocusRef.current = edit.focus
    commitLines(edit.lines)
  }

  // No deps: the handle closes over the current lines, so it is rebuilt every render.
  useImperativeHandle(ref, () => ({
    schedule: saver.schedule,
    flush: saver.flush,
    appendLines: (newLines) => commitLines(appendLines(lines, newLines).lines)
  }))
  useEffect(() => () => void saver.flush().catch(() => {}), [saver])

  useLayoutEffect(() => {
    const focus = pendingFocusRef.current
    if (!focus) return
    pendingFocusRef.current = null
    const input = inputRefs.current[focus.index]
    input?.focus()
    input?.setSelectionRange(focus.caret, focus.caret)
  })

  // Always show one empty row at the end to type into.
  const rows = lines.at(-1) === '' ? lines : [...lines, '']
  const wovenRows = woven ? wovenForLines(rows, woven) : []
  const tabbableIndex = Math.min(focusedIndex, rows.length - 1)

  // Edits on the trailing placeholder row include it; edits elsewhere leave it out.
  const baseFor = (index: number): string[] => (index < lines.length ? lines : rows)

  // Returns the lines with the input's selection deleted, and the caret where it was.
  const withoutSelection = (
    input: HTMLTextAreaElement,
    index: number
  ): { base: string[]; caret: number } => {
    const start = input.selectionStart ?? input.value.length
    const end = input.selectionEnd ?? start
    const base = [...baseFor(index)]
    base[index] = input.value.slice(0, start) + input.value.slice(end)
    return { base, caret: start }
  }

  const focusRow = (index: number, caret: number): void => {
    const input = inputRefs.current[index]
    if (!input) return
    input.focus()
    const clampedCaret = Math.min(caret, input.value.length)
    input.setSelectionRange(clampedCaret, clampedCaret)
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>, index: number): void => {
    if (event.nativeEvent.isComposing) return
    const input = event.currentTarget
    const caret = input.selectionStart ?? 0
    const caretAt = (position: number): boolean =>
      input.selectionStart === position && input.selectionEnd === position
    const isLastRow = index === rows.length - 1
    if (event.key === 'Enter') {
      event.preventDefault()
      if (isLastRow && input.value === '') return
      const { base, caret: splitAt } = withoutSelection(input, index)
      applyEdit(splitLine(base, index, splitAt))
    } else if (event.key === 'Backspace' && index > 0 && caret === 0 && input.selectionEnd === 0) {
      event.preventDefault()
      applyEdit(mergeWithPrevious(baseFor(index), index))
    } else if (event.key === 'ArrowUp' && index > 0 && caretAt(0)) {
      // Elsewhere in a wrapped line the browser moves the caret within it.
      event.preventDefault()
      focusRow(index - 1, 0)
    } else if (event.key === 'ArrowDown' && !isLastRow && caretAt(input.value.length)) {
      event.preventDefault()
      focusRow(index + 1, Infinity)
    }
  }

  const handlePaste = (event: React.ClipboardEvent<HTMLTextAreaElement>, index: number): void => {
    const pasted = event.clipboardData.getData('text/plain')
    if (!pasted.includes('\n')) return
    event.preventDefault()
    const { base, caret } = withoutSelection(event.currentTarget, index)
    applyEdit(pasteLines(base, index, caret, pasted))
  }

  return (
    <>
      <ul className="note-lines">
        {rows.map((line, index) => {
          const wovenLine = wovenRows[index]
          const hasDetails = wovenLine != null && wovenLine.details.length > 0
          return (
            <li key={index} className="note-line">
              <textarea
                ref={(element) => {
                  inputRefs.current[index] = element
                }}
                rows={1}
                className="note-line-input"
                aria-label={`Note ${index + 1}`}
                placeholder={index === rows.length - 1 ? 'Write a note…' : undefined}
                tabIndex={index === tabbableIndex ? 0 : -1}
                value={line}
                onChange={(event) => {
                  const nextLines = [...baseFor(index)]
                  // A newline from drag-and-drop or an IME splits the line, like paste does.
                  if (event.target.value.includes('\n')) {
                    nextLines[index] = ''
                    applyEdit(pasteLines(nextLines, index, 0, event.target.value))
                    return
                  }
                  nextLines[index] = event.target.value
                  commitLines(nextLines)
                }}
                onFocus={() => setFocusedIndex(index)}
                onKeyDown={(event) => handleKeyDown(event, index)}
                onPaste={(event) => handlePaste(event, index)}
              />
              {hasDetails && (
                <ul className={`note-line-details${wovenLine.stale ? ' stale' : ''}`}>
                  {wovenLine.details.map((detail, detailIndex) => (
                    <li key={detailIndex}>{detail}</li>
                  ))}
                </ul>
              )}
              {hasDetails && wovenLine.stale && (
                <span className="note-line-stale">Out of date — regenerate to update</span>
              )}
            </li>
          )
        })}
      </ul>
      <div role="alert" className="my-notes-error">
        {saveFailed && 'Couldn’t save your notes. They’ll be retried when you keep typing.'}
      </div>
    </>
  )
}
