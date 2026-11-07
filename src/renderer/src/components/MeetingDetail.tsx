import { useCallback, useEffect, useRef, useState } from 'react'
import { TagPicker } from './TagPicker'
import { getAiConfig } from '../lib/ai-config'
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
  highlightQuery?: string | null
  onBack: () => void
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
  highlightQuery = null,
  onBack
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
  const titleInputRef = useRef<HTMLInputElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)

  const loadMeetingData = useCallback(async (): Promise<void> => {
    const [meetingData, notesData, transcriptsData, tagsData, templatesData] = await Promise.all([
      window.mintAPI.getMeeting(meetingId),
      window.mintAPI.getMeetingNotes(meetingId),
      window.mintAPI.getMeetingTranscripts(meetingId),
      window.mintAPI.getTags(),
      window.mintAPI.listTemplates()
    ])

    setMeeting(meetingData)
    if (notesData) setNotes(notesData)
    setTranscripts(transcriptsData)
    setAvailableTags(tagsData)
    setTemplates(templatesData)
    setSelectedTemplateId(
      meetingData.templateId ?? localStorage.getItem('defaultTemplateId') ?? 'general'
    )
  }, [meetingId])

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

  const commitRename = async (): Promise<void> => {
    const trimmed = editTitle.trim()
    if (trimmed && meeting && trimmed !== meeting.title) {
      await window.mintAPI.renameMeeting(meetingId, trimmed)
      setMeeting({ ...meeting, title: trimmed })
    }
    setIsEditingTitle(false)
  }

  const handleToggleTag = async (tagId: string): Promise<void> => {
    if (!meeting) return
    const currentTags = meeting.tags ?? []
    const newTags = currentTags.includes(tagId)
      ? currentTags.filter((t) => t !== tagId)
      : [...currentTags, tagId]
    await window.mintAPI.setMeetingTags(meetingId, newTags)
    setMeeting({ ...meeting, tags: newTags })
  }

  const filteredTranscripts = transcripts.filter((transcript) =>
    transcript.content.toLowerCase().includes(searchQuery.toLowerCase())
  )

  const handleGenerateNotes = async (): Promise<void> => {
    if (!meeting) return
    setIsGenerating(true)
    setGenerateError(null)
    try {
      const generatedNotes = await window.mintAPI.generateNotes({
        meetingId,
        templateId: selectedTemplateId,
        ai: getAiConfig()
      })
      setNotes(generatedNotes)
      setMeeting({ ...meeting, status: 'completed', templateId: selectedTemplateId })
    } catch (error) {
      setGenerateError(error instanceof Error ? error.message : 'Failed to generate notes.')
    } finally {
      setIsGenerating(false)
    }
  }

  const hasTranscripts = transcripts.length > 0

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
      <div className="meeting-detail">
        <button onClick={onBack}>Back to Meetings</button>
        <p>Loading…</p>
      </div>
    )
  }

  return (
    <div className="meeting-detail" ref={contentRef}>
      <div className="detail-header-actions">
        <button className="back-button" onClick={onBack}>
          Back to Meetings
        </button>
        <button
          className="delete-button"
          onClick={async () => {
            const confirmed = await window.mintAPI.confirm({
              message: `Delete “${meeting.title}”?`,
              detail: 'Its transcript and notes will be permanently deleted.',
              confirmLabel: 'Delete Meeting'
            })
            if (!confirmed) return
            await window.mintAPI.deleteMeeting(meetingId)
            onBack()
          }}
        >
          Delete
        </button>
      </div>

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
        {availableTags
          .filter((t) => (meeting.tags ?? []).includes(t.id))
          .map((tag) => (
            <span key={tag.id} className="tag-label">
              <span className="tag-dot" style={{ background: tag.color }} />
              {tag.name}
            </span>
          ))}
        <TagPicker
          tags={availableTags}
          selectedTagIds={meeting.tags ?? []}
          onToggleTag={handleToggleTag}
        />
      </div>
      <p className="meeting-date">{new Date(meeting.startedAt).toLocaleString()}</p>
      <span className={`status-badge status-${meeting.status}`}>{meeting.status}</span>

      <div className="tabs">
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
          <div role="status">{isGenerating && <p>Generating notes…</p>}</div>
          <div role="alert">
            {generateError && <p className="generate-error">{generateError}</p>}
          </div>
          {isGenerating ? null : notes ? (
            <div className="summary-content">
              {notes.sections.map((section, sectionIndex) => (
                <section key={sectionIndex} className="summary-section">
                  <h3>{section.title}</h3>
                  {section.format === 'paragraph' &&
                    section.items.map((item, index) => (
                      <p key={index}>
                        <HighlightedText text={item} query={activeHighlight} />
                      </p>
                    ))}
                  {section.format === 'bullets' && section.items.length > 0 && (
                    <ul>
                      {section.items.map((item, index) => (
                        <li key={index}>
                          <HighlightedText text={item} query={activeHighlight} />
                        </li>
                      ))}
                    </ul>
                  )}
                  {section.format === 'tasks' && section.items.length > 0 && (
                    <ul className="action-items">
                      {section.items.map((item, index) => (
                        <li key={index} className="action-item">
                          <label>
                            <input type="checkbox" />
                            <span>
                              <HighlightedText text={item} query={activeHighlight} />
                            </span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}

              <div className="generate-notes-row">
                {templateSelect}
                <button className="generate-notes-button" onClick={handleGenerateNotes}>
                  Regenerate Notes
                </button>
              </div>
            </div>
          ) : (
            <div className="no-notes">
              {hasTranscripts ? (
                <>
                  <p>No notes have been generated for this meeting yet.</p>
                  {templateSelect}
                  <button className="generate-notes-button" onClick={handleGenerateNotes}>
                    Generate Notes
                  </button>
                </>
              ) : (
                <p>No transcript available to generate notes from.</p>
              )}
            </div>
          )}
        </div>
      )}

      {activeTab === 'transcript' && (
        <div className="tab-content">
          <input
            className="transcript-search"
            type="text"
            placeholder="Search transcript…"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
          />
          {filteredTranscripts.length === 0 ? (
            <p>No transcript entries found.</p>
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
