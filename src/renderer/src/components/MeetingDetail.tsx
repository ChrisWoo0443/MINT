import { shouldStartRename, type RenameRequest } from '../lib/shortcuts'
import { useCallback, useEffect, useRef, useState } from 'react'
import { TagPicker } from './TagPicker'
import { NoteLinesEditor, type NoteLinesHandle } from './NoteLinesEditor'
import { getAiConfig } from '../lib/ai-config'
import { mergeWovenNotes } from '../../../shared/woven-notes'
import type { NoteData, NoteTemplate } from '../../../shared/api-types'

interface TagDefinition {
  id: string
  name: string
  color: string
}

interface Meeting {
  id: string
  title: string
  startedAt: string
  endedAt: string | null
  status: string
  tags?: string[]
  templateId?: string
}

interface Transcript {
  speaker: string | null
  content: string
  timestampStart: number
}

type ActiveTab = 'summary' | 'transcript'

interface MeetingDetailProps {
  meetingId: string
  // Tags come from library state so the context menu and the picker stay in sync.
  tags: string[]
  onToggleTag: (tagId: string) => void
  highlightQuery?: string | null
  onRequestDelete: (meetingId: string) => void
  onChanged: () => void
  onContextMenu?: (e: React.MouseEvent) => void
  renameRequest?: RenameRequest | null
  onRenameHandled?: () => void
}

function formatTimestamp(seconds: number): string {
  const totalSeconds = Math.floor(seconds)
  const minutes = Math.floor(totalSeconds / 60)
  const remainingSeconds = totalSeconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}`
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function HighlightedText({
  text,
  query
}: {
  text: string
  query: string | null
}): React.JSX.Element {
  if (!query) return <>{text}</>
  const regex = new RegExp(`(${escapeRegExp(query)})`, 'gi')
  const parts = text.split(regex)
  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <mark key={index} className="search-highlight">
            {part}
          </mark>
        ) : (
          <span key={index}>{part}</span>
        )
      )}
    </>
  )
}

export function MeetingDetail({
  meetingId,
  tags,
  onToggleTag,
  highlightQuery = null,
  onRequestDelete,
  onChanged,
  onContextMenu,
  renameRequest = null,
  onRenameHandled
}: MeetingDetailProps): React.JSX.Element {
  const [meeting, setMeeting] = useState<Meeting | null>(null)
  const [notes, setNotes] = useState<NoteData | null>(null)
  const [transcripts, setTranscripts] = useState<Transcript[]>([])
  const [activeTab, setActiveTab] = useState<ActiveTab>('summary')
  const [availableTags, setAvailableTags] = useState<TagDefinition[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [templates, setTemplates] = useState<NoteTemplate[]>([])
  const [selectedTemplateId, setSelectedTemplateId] = useState('general')
  const [isGenerating, setIsGenerating] = useState(false)
  const [generateError, setGenerateError] = useState<string | null>(null)
  const [isEditingTitle, setIsEditingTitle] = useState(false)
  const [editTitle, setEditTitle] = useState('')
  const [activeHighlight, setActiveHighlight] = useState<string | null>(highlightQuery)
  const [myNotes, setMyNotes] = useState('')
  const [rawNotes, setRawNotes] = useState('')
  const [addedMessage, setAddedMessage] = useState('')
  const [isExportOpen, setIsExportOpen] = useState(false)
  const [includeTranscript, setIncludeTranscript] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const exportButtonRef = useRef<HTMLButtonElement>(null)
  const [exportStatus, setExportStatus] = useState('')
  const [exportError, setExportError] = useState('')
  const myNotesRef = useRef<NoteLinesHandle>(null)
  const titleInputRef = useRef<HTMLInputElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)

  const loadMeetingData = useCallback(async (): Promise<void> => {
    const [
      meetingData,
      notesData,
      transcriptsData,
      tagsData,
      templatesData,
      myNotesData,
      rawNotesData
    ] = await Promise.all([
      window.mintAPI.getMeeting(meetingId),
      window.mintAPI.getMeetingNotes(meetingId),
      window.mintAPI.getMeetingTranscripts(meetingId),
      window.mintAPI.getTags(),
      window.mintAPI.listTemplates(),
      window.mintAPI.getMyNotes(meetingId),
      window.mintAPI.getRawNotes(meetingId)
    ])
    setMyNotes(myNotesData)
    setRawNotes(rawNotesData)

    setMeeting(meetingData)
    if (notesData) setNotes(notesData)
    setTranscripts(transcriptsData)
    setAvailableTags(tagsData)
    setTemplates(templatesData)
    setSelectedTemplateId(
      meetingData.templateId ?? localStorage.getItem('defaultTemplateId') ?? 'general'
    )
  }, [meetingId])

  const runExport = async (format: 'clipboard' | 'markdown' | 'pdf'): Promise<void> => {
    setExportStatus('')
    setExportError('')
    setIsExporting(true)
    try {
      const result = await window.mintAPI.exportMeeting({ meetingId, includeTranscript, format })
      if (result.saved) setExportStatus(format === 'clipboard' ? 'Copied' : 'Saved')
    } catch (error) {
      setExportError(error instanceof Error ? error.message : 'Export failed')
    } finally {
      setIsExporting(false)
    }
  }

  useEffect(() => {
    loadMeetingData()
  }, [loadMeetingData])

  useEffect(() => {
    if (isEditingTitle) titleInputRef.current?.select()
  }, [isEditingTitle])

  useEffect(() => {
    if (!activeHighlight || !meeting) return
    const lowered = activeHighlight.toLowerCase()
    const summaryHasMatch =
      notes !== null &&
      notes.sections.some((section) =>
        section.items.some((item) => item.toLowerCase().includes(lowered))
      )
    const transcriptHasMatch = transcripts.some((transcript) =>
      transcript.content.toLowerCase().includes(lowered)
    )
    if (!summaryHasMatch && transcriptHasMatch) setActiveTab('transcript')
  }, [activeHighlight, meeting, notes, transcripts])

  useEffect(() => {
    if (!activeHighlight) return
    const frame = requestAnimationFrame(() => {
      const firstMatch = contentRef.current?.querySelector('.search-highlight')
      firstMatch?.scrollIntoView({ block: 'center' })
    })
    return () => cancelAnimationFrame(frame)
  }, [activeHighlight, activeTab, notes, transcripts])

  useEffect(() => {
    if (!activeHighlight) return
    const timeout = setTimeout(() => setActiveHighlight(null), 4000)
    return () => clearTimeout(timeout)
  }, [activeHighlight])

  const startRename = (): void => {
    if (!meeting) return
    setEditTitle(meeting.title)
    setIsEditingTitle(true)
  }

  // A context-menu Rename targets one meeting; start editing once it has loaded, then clear it.
  const handledRenameNonceRef = useRef(0)
  useEffect(() => {
    if (!meeting || !renameRequest) return
    if (!shouldStartRename(renameRequest, meetingId, handledRenameNonceRef.current)) return
    handledRenameNonceRef.current = renameRequest.nonce
    setEditTitle(meeting.title)
    setIsEditingTitle(true)
    onRenameHandled?.()
  }, [renameRequest, meeting, meetingId, onRenameHandled])

  const commitRename = async (): Promise<void> => {
    const trimmed = editTitle.trim()
    if (trimmed && meeting && trimmed !== meeting.title) {
      await window.mintAPI.renameMeeting(meetingId, trimmed)
      setMeeting({ ...meeting, title: trimmed })
      onChanged()
    }
    setIsEditingTitle(false)
  }

  const filteredTranscripts = transcripts.filter((transcript) =>
    transcript.content.toLowerCase().includes(searchQuery.toLowerCase())
  )

  const handleGenerateNotes = async (): Promise<void> => {
    if (!meeting) return
    setIsGenerating(true)
    setGenerateError(null)
    try {
      await myNotesRef.current?.flush().catch(() => {})
      const generatedNotes = await window.mintAPI.generateNotes({
        meetingId,
        templateId: selectedTemplateId,
        ai: getAiConfig()
      })
      setNotes(generatedNotes)
      // Notes are already shown; a failed refresh only delays the details under the user's lines.
      void window.mintAPI
        .getRawNotes(meetingId)
        .then(setRawNotes)
        .catch(() => {})
      setMeeting({ ...meeting, status: 'completed', templateId: selectedTemplateId })
      onChanged()
    } catch (error) {
      setGenerateError(error instanceof Error ? error.message : 'Failed to generate notes.')
    } finally {
      setIsGenerating(false)
    }
  }

  useEffect(() => {
    if (!addedMessage) return
    const timeout = setTimeout(() => setAddedMessage(''), 2000)
    return () => clearTimeout(timeout)
  }, [addedMessage])

  const addToMyNotes = (items: string[]): void => {
    myNotesRef.current?.appendLines(items)
    setAddedMessage('Added')
  }

  const addItemButton = (item: string): React.JSX.Element => (
    <button
      type="button"
      className="add-to-notes-button add-item-button"
      aria-label={`Add to your notes: ${item.split(/\s+/).slice(0, 6).join(' ')}`}
      onClick={() => addToMyNotes([item])}
    >
      Add
    </button>
  )

  const hasTranscripts = transcripts.length > 0
  const woven = mergeWovenNotes(myNotes, rawNotes)
  // A woven-only reply has its details under the user's lines and nothing for this column.
  const hasEmptyAiNotes = !isGenerating && notes !== null && notes.sections.length === 0

  const templateSelect = (
    <select
      className="template-select"
      aria-label="Note template"
      value={selectedTemplateId}
      onChange={(event) => setSelectedTemplateId(event.target.value)}
    >
      {templates.map((template) => (
        <option key={template.id} value={template.id}>
          {template.name}
        </option>
      ))}
    </select>
  )

  if (!meeting) {
    return (
      <div className="meeting-detail page">
        <p className="list-message">Loading…</p>
      </div>
    )
  }

  return (
    <div className="meeting-detail page" ref={contentRef}>
      <div className="detail-toolbar">
        {hasTranscripts && (
          <>
            {templateSelect}
            <button
              className="generate-notes-button"
              onClick={handleGenerateNotes}
              disabled={isGenerating}
            >
              {notes ? 'Regenerate Notes' : 'Generate Notes'}
            </button>
          </>
        )}
        <div
          className="export-menu"
          onKeyDown={(event) => {
            if (event.key === 'Escape' && isExportOpen) {
              event.preventDefault()
              setIsExportOpen(false)
              exportButtonRef.current?.focus()
            }
          }}
        >
          <button
            ref={exportButtonRef}
            className="export-button"
            aria-expanded={isExportOpen}
            aria-controls="export-popover"
            onClick={() => {
              if (!isExportOpen) {
                setExportStatus('')
                setExportError('')
              }
              setIsExportOpen((wasOpen) => !wasOpen)
            }}
          >
            Export
          </button>
          {isExportOpen && (
            <div id="export-popover" className="export-popover">
              <p className="export-popover-heading">Export</p>
              <label className="export-option">
                <input
                  type="checkbox"
                  checked={includeTranscript}
                  onChange={(event) => setIncludeTranscript(event.target.checked)}
                />
                Include transcript
              </label>
              <div className="export-actions">
                <button disabled={isExporting} onClick={() => runExport('clipboard')}>
                  Copy to Clipboard
                </button>
                <button disabled={isExporting} onClick={() => runExport('markdown')}>
                  Save as Markdown…
                </button>
                <button disabled={isExporting} onClick={() => runExport('pdf')}>
                  Save as PDF…
                </button>
              </div>
              <p role="status" className="export-status">
                {exportStatus}
              </p>
              {exportError && (
                <p role="alert" className="export-error">
                  {exportError}
                </p>
              )}
            </div>
          )}
        </div>
        <TagPicker tags={availableTags} selectedTagIds={tags} onToggleTag={onToggleTag} />
        <button
          className="delete-button"
          aria-label="Delete meeting"
          onClick={() => onRequestDelete(meetingId)}
        >
          Delete
        </button>
      </div>

      <header className="detail-hero" onContextMenu={onContextMenu}>
        {isEditingTitle ? (
          <input
            ref={titleInputRef}
            className="rename-input rename-input-detail"
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitRename()
              if (e.key === 'Escape') setIsEditingTitle(false)
            }}
            aria-label="Meeting title"
          />
        ) : (
          <h2>
            <button
              type="button"
              className="editable-title-button"
              onClick={startRename}
              title="Rename meeting"
            >
              {meeting.title}
            </button>
          </h2>
        )}
        <div className="detail-tags-row">
          <span className="meeting-date">{new Date(meeting.startedAt).toLocaleString()}</span>
          <span className={`status-badge status-${meeting.status}`}>{meeting.status}</span>
          <span className="detail-meta-divider" aria-hidden="true" />
          {availableTags
            .filter((t) => tags.includes(t.id))
            .map((tag) => (
              <span
                key={tag.id}
                className="tag-label"
                style={{ '--tag-color': tag.color } as React.CSSProperties}
              >
                <span className="tag-dot" />
                {tag.name}
              </span>
            ))}
        </div>
      </header>

      <div className="tabs" role="group" aria-label="View">
        <button
          className={`tab ${activeTab === 'summary' ? 'tab-active' : ''}`}
          aria-pressed={activeTab === 'summary'}
          onClick={() => setActiveTab('summary')}
        >
          Summary
        </button>
        <button
          className={`tab ${activeTab === 'transcript' ? 'tab-active' : ''}`}
          aria-pressed={activeTab === 'transcript'}
          onClick={() => setActiveTab('transcript')}
        >
          Transcript
        </button>
      </div>

      {activeTab === 'summary' && (
        <div className="tab-content">
          <div role="status">
            {isGenerating && <p className="generating thinking">Generating notes</p>}
          </div>
          <div role="alert">
            {generateError && <p className="generate-error">{generateError}</p>}
          </div>
          <section className="your-notes" aria-labelledby="your-notes-heading">
            <h3 id="your-notes-heading">Your notes</h3>
            <NoteLinesEditor
              ref={myNotesRef}
              meetingId={meetingId}
              text={myNotes}
              onTextChange={setMyNotes}
              woven={woven.lines}
            />
            <div role="status" className="added-status">
              {addedMessage}
            </div>
          </section>
          {!hasEmptyAiNotes && (
            <section className="ai-notes-column" aria-labelledby="ai-notes-heading">
              <h3 id="ai-notes-heading">AI notes</h3>
              {isGenerating ? null : notes ? (
                <div className="summary-content">
                  {notes.sections.map((section, sectionIndex) => (
                    <section key={sectionIndex} className="summary-section">
                      <div className="summary-section-header">
                        <h3>{section.title}</h3>
                        <button
                          type="button"
                          className="add-to-notes-button"
                          aria-label={`Add section to your notes: ${section.title}`}
                          onClick={() => addToMyNotes(section.items)}
                        >
                          Add section
                        </button>
                      </div>
                      {section.format === 'paragraph' &&
                        section.items.map((item, index) => (
                          <p key={index} className="summary-item">
                            <HighlightedText text={item} query={activeHighlight} />
                            {addItemButton(item)}
                          </p>
                        ))}
                      {section.format === 'bullets' && section.items.length > 0 && (
                        <ul>
                          {section.items.map((item, index) => (
                            <li key={index} className="summary-item">
                              <HighlightedText text={item} query={activeHighlight} />
                              {addItemButton(item)}
                            </li>
                          ))}
                        </ul>
                      )}
                      {section.format === 'tasks' && section.items.length > 0 && (
                        <ul className="action-items">
                          {section.items.map((item, index) => (
                            <li key={index} className="action-item summary-item">
                              <label>
                                <input type="checkbox" />
                                <span>
                                  <HighlightedText text={item} query={activeHighlight} />
                                </span>
                              </label>
                              {addItemButton(item)}
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                  ))}
                </div>
              ) : (
                <div className="no-notes">
                  {hasTranscripts ? (
                    <p>No notes have been generated for this meeting yet.</p>
                  ) : (
                    <p>No transcript available to generate notes from.</p>
                  )}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {activeTab === 'transcript' && (
        <div className="tab-content">
          <input
            className="transcript-search"
            type="search"
            aria-label="Search transcript"
            placeholder="Search transcript…"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
          />
          {filteredTranscripts.length === 0 ? (
            <p className="list-message">No transcript entries found.</p>
          ) : (
            <div className="transcript-list">
              {filteredTranscripts.map((transcript, index) => (
                <div key={index} className="transcript-row">
                  <span className="transcript-timestamp">
                    {formatTimestamp(transcript.timestampStart)}
                  </span>
                  <span className="transcript-speaker">{transcript.speaker ?? 'Unknown'}</span>
                  <span className="transcript-content">
                    <HighlightedText text={transcript.content} query={activeHighlight} />
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
