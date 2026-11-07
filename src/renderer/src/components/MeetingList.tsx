import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { MeetingCard } from './MeetingCard'
import { BrandMark } from './BrandMark'
import { AskSourceButtons } from './AskPage'
import { getAiConfig } from '../lib/ai-config'
import { isCurrentQuery } from '../lib/ask-state'
import type { AskChat } from '../../../shared/api-types'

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
}

interface CustomSection {
  id: string
  name: string
}

interface MeetingListProps {
  onSelectMeeting: (meetingId: string, searchQuery?: string) => void
  onStartRecording: () => void
  onContinueInAsk: (chatId: string) => void
  startError?: string | null
  isRecording?: boolean
  onReturnToRecording?: () => void
}

function getDateSection(dateStr: string): string {
  const date = new Date(dateStr)
  const now = new Date()

  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const startOfYesterday = new Date(startOfToday.getTime() - 86400000)
  const startOfWeek = new Date(startOfToday)
  startOfWeek.setDate(startOfToday.getDate() - startOfToday.getDay())
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)

  if (date >= startOfToday) return 'Today'
  if (date >= startOfYesterday) return 'Yesterday'
  if (date >= startOfWeek) return 'This Week'
  if (date >= startOfMonth) return 'This Month'
  return 'Older'
}

const DATE_SECTION_ORDER = ['Today', 'Yesterday', 'This Week', 'This Month', 'Older']

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

function saveJson(key: string, value: unknown): void {
  localStorage.setItem(key, JSON.stringify(value))
}

export function MeetingList({
  onSelectMeeting,
  onStartRecording,
  onContinueInAsk,
  startError = null,
  isRecording = false,
  onReturnToRecording
}: MeetingListProps): React.JSX.Element {
  const [meetings, setMeetings] = useState<Meeting[]>([])
  const [availableTags, setAvailableTags] = useState<TagDefinition[]>([])
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>(
    () => loadJson('collapsedSections', {})
  )
  const [sectionNames, setSectionNames] = useState<Record<string, string>>(
    () => loadJson('sectionNames', {})
  )
  const [customSections, setCustomSections] = useState<CustomSection[]>(
    () => loadJson('customSections', [])
  )
  const [sectionAssignments, setSectionAssignments] = useState<Record<string, string>>(
    () => loadJson('sectionAssignments', {})
  )
  const [editingSection, setEditingSection] = useState<string | null>(null)
  const [editValue, setEditValue] = useState('')
  const [dragOverSection, setDragOverSection] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<Meeting[] | null>(null)
  const [searching, setSearching] = useState(false)
  const [quickAnswer, setQuickAnswer] = useState<AskChat | null>(null)
  const [asking, setAsking] = useState(false)
  const [askError, setAskError] = useState<string | null>(null)
  const searchQueryRef = useRef(searchQuery)
  const dragCounters = useRef(new Map<string, number>())
  const transcriptionProvider = localStorage.getItem('transcriptionProvider') || 'local'
  const canRecord =
    transcriptionProvider === 'local' || Boolean(localStorage.getItem('deepgramApiKey'))

  const loadData = useCallback(async (): Promise<void> => {
    const [meetingsData, tagsData] = await Promise.all([
      window.mintAPI.listMeetings(),
      window.mintAPI.getTags()
    ])
    setMeetings(meetingsData)
    setAvailableTags(tagsData)
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadData()
  }, [loadData])

  useEffect(() => {
    searchQueryRef.current = searchQuery
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setQuickAnswer(null)
    setAskError(null)
  }, [searchQuery])

  useEffect(() => {
    const trimmed = searchQuery.trim()
    if (!trimmed) {
      setSearchResults(null)
      setSearching(false)
      return
    }

    setSearching(true)
    let cancelled = false
    const handle = setTimeout(async () => {
      const results = await window.mintAPI.searchMeetings(trimmed)
      if (cancelled) return
      const tagsById = new Map(meetings.map((m) => [m.id, m.tags]))
      setSearchResults(
        results.map((m) => ({
          id: m.id,
          title: m.title,
          startedAt: m.startedAt,
          endedAt: m.endedAt,
          status: m.status,
          tags: tagsById.get(m.id) ?? m.tags
        }))
      )
      setSearching(false)
    }, 200)

    return (): void => {
      cancelled = true
      clearTimeout(handle)
    }
  }, [searchQuery, meetings])

  const askAboutQuery = async (): Promise<void> => {
    const question = searchQuery.trim()
    if (!question || asking) return
    setAsking(true)
    setAskError(null)
    setQuickAnswer(null)
    try {
      const answer = await window.mintAPI.ask.send({ question, ai: getAiConfig() })
      if (isCurrentQuery(question, searchQueryRef.current)) setQuickAnswer(answer)
    } catch (error) {
      if (isCurrentQuery(question, searchQueryRef.current)) {
        setAskError(error instanceof Error ? error.message : 'Unable to get an answer. Try again.')
      }
    } finally {
      setAsking(false)
    }
  }

  const quickAnswerMessage = quickAnswer?.messages[quickAnswer.messages.length - 1]

  const dateSectionSet = useMemo(() => new Set(DATE_SECTION_ORDER), [])

  const { customGroups, dateGroups } = useMemo(() => {
    const customSectionIds = new Set(customSections.map((s) => s.id))

    const customMap = new Map<string, Meeting[]>()
    for (const section of customSections) {
      customMap.set(section.id, [])
    }

    const dateMap = new Map<string, Meeting[]>()

    for (const meeting of meetings) {
      const assigned = sectionAssignments[meeting.id]

      if (assigned && customSectionIds.has(assigned)) {
        customMap.get(assigned)!.push(meeting)
      } else {
        const dateSection =
          assigned && dateSectionSet.has(assigned) ? assigned : getDateSection(meeting.startedAt)
        const list = dateMap.get(dateSection) || []
        list.push(meeting)
        dateMap.set(dateSection, list)
      }
    }

    const customResult = customSections.map((section) => ({
      section: section.id,
      name: section.name,
      isCustom: true as const,
      meetings: customMap.get(section.id) || []
    }))

    const dateResult = DATE_SECTION_ORDER.filter((section) => dateMap.has(section)).map(
      (section) => ({
        section,
        name: sectionNames[section] || section,
        isCustom: false as const,
        meetings: dateMap.get(section)!
      })
    )

    return { customGroups: customResult, dateGroups: dateResult }
  }, [meetings, customSections, sectionAssignments, sectionNames, dateSectionSet])

  const allGroups = useMemo(
    () => [...customGroups, ...dateGroups],
    [customGroups, dateGroups]
  )

  const toggleCollapse = (section: string): void => {
    setCollapsed((prev) => {
      const next = { ...prev, [section]: !prev[section] }
      saveJson('collapsedSections', next)
      return next
    })
  }

  const startRename = (section: string, currentName: string): void => {
    setEditingSection(section)
    setEditValue(currentName)
  }

  const commitRename = (): void => {
    if (!editingSection) return
    const trimmed = editValue.trim()

    const customSection = customSections.find((s) => s.id === editingSection)
    if (customSection) {
      if (trimmed) {
        setCustomSections((prev) => {
          const next = prev.map((s) => (s.id === editingSection ? { ...s, name: trimmed } : s))
          saveJson('customSections', next)
          return next
        })
      }
    } else {
      setSectionNames((prev) => {
        const next = { ...prev }
        if (!trimmed || trimmed === editingSection) {
          delete next[editingSection]
        } else {
          next[editingSection] = trimmed
        }
        saveJson('sectionNames', next)
        return next
      })
    }
    setEditingSection(null)
  }

  const addCustomSection = (): void => {
    const newSection: CustomSection = {
      id: `section-${Date.now()}`,
      name: 'New Section'
    }
    setCustomSections((prev) => {
      const next = [...prev, newSection]
      saveJson('customSections', next)
      return next
    })
    startRename(newSection.id, newSection.name)
  }

  const deleteCustomSection = (sectionId: string): void => {
    setCustomSections((prev) => {
      const next = prev.filter((s) => s.id !== sectionId)
      saveJson('customSections', next)
      return next
    })
    setSectionAssignments((prev) => {
      const next = { ...prev }
      for (const [meetingId, assignedSection] of Object.entries(next)) {
        if (assignedSection === sectionId) delete next[meetingId]
      }
      saveJson('sectionAssignments', next)
      return next
    })
  }

  const moveMeeting = (meetingId: string, targetSectionId: string | null): void => {
    setSectionAssignments((prev) => {
      const next = { ...prev }
      if (targetSectionId === null) {
        delete next[meetingId]
      } else {
        next[meetingId] = targetSectionId
      }
      saveJson('sectionAssignments', next)
      return next
    })
  }

  const handleSectionDragEnter = (e: React.DragEvent, sectionId: string): void => {
    e.preventDefault()
    const counters = dragCounters.current
    counters.set(sectionId, (counters.get(sectionId) || 0) + 1)
    setDragOverSection(sectionId)
  }

  const handleSectionDragOver = (e: React.DragEvent): void => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
  }

  const handleSectionDragLeave = (sectionId: string): void => {
    const counters = dragCounters.current
    const count = (counters.get(sectionId) || 1) - 1
    counters.set(sectionId, count)
    if (count <= 0) {
      counters.delete(sectionId)
      setDragOverSection((prev) => (prev === sectionId ? null : prev))
    }
  }

  const handleSectionDrop = (e: React.DragEvent, sectionId: string): void => {
    e.preventDefault()
    e.stopPropagation()
    dragCounters.current.clear()
    setDragOverSection(null)
    const meetingId = e.dataTransfer.getData('application/x-mint-meeting')
    if (!meetingId) return

    moveMeeting(meetingId, sectionId)
  }

  const handleDeleteMeeting = async (meetingId: string): Promise<void> => {
    await window.mintAPI.deleteMeeting(meetingId)
    setMeetings((prev) => prev.filter((m) => m.id !== meetingId))
    setSectionAssignments((prev) => {
      const next = { ...prev }
      delete next[meetingId]
      saveJson('sectionAssignments', next)
      return next
    })
  }

  const handleToggleTag = async (meetingId: string, tagId: string): Promise<void> => {
    const meeting = meetings.find((m) => m.id === meetingId)
    if (!meeting) return
    const currentTags = meeting.tags ?? []
    const newTags = currentTags.includes(tagId)
      ? currentTags.filter((t) => t !== tagId)
      : [...currentTags, tagId]
    await window.mintAPI.setMeetingTags(meetingId, newTags)
    setMeetings((prev) => prev.map((m) => (m.id === meetingId ? { ...m, tags: newTags } : m)))
  }

  const todayLabel = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric'
  })

  return (
    <div className="meeting-list page">
      <header className="page-header meeting-list-header">
        <div className="page-heading">
          <p className="page-eyebrow">{todayLabel}</p>
          <h2 className="page-title">Meetings</h2>
        </div>
        <div className="meeting-list-actions">
          <button
            className="add-section-button icon-button"
            onClick={addCustomSection}
            title="New section"
            aria-label="New section"
          >
            +
          </button>
          {isRecording ? (
            <button className="record-button record-button-live" onClick={onReturnToRecording}>
              Return to Recording
            </button>
          ) : (
            <button className="record-button" onClick={onStartRecording} disabled={!canRecord}>
              Start Recording
            </button>
          )}
        </div>
      </header>
      {!canRecord && (
        <div className="settings-hint callout">
          To record, add a Deepgram API key in Settings or switch to the Local provider.
        </div>
      )}
      <div role="alert">
        {startError && <p className="error callout callout-error">{startError}</p>}
      </div>
      <div className="meeting-search">
        <input
          type="search"
          aria-label="Search meetings"
          maxLength={4000}
          placeholder="Search meetings, transcripts, and notes…"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) askAboutQuery()
          }}
        />
        <button
          type="button"
          className="ask-ai-button"
          onClick={askAboutQuery}
          disabled={!searchQuery.trim() || asking}
        >
          Ask AI
        </button>
      </div>
      <div role="status" className="quick-ask-status">
        {asking && <span className="thinking">Thinking</span>}
      </div>
      <div role="alert">
        {askError && <p className="error callout callout-error">{askError}</p>}
      </div>
      {quickAnswer && quickAnswerMessage && (
        <div className="quick-ask-card">
          <p className="quick-ask-eyebrow">Answer</p>
          <p className="ask-message-text">{quickAnswerMessage.content}</p>
          <div className="quick-ask-footer">
            <AskSourceButtons
              sources={quickAnswerMessage.sources ?? []}
              onOpenMeeting={(meetingId) => onSelectMeeting(meetingId)}
            />
            <button
              type="button"
              className="secondary-button"
              onClick={() => onContinueInAsk(quickAnswer.id)}
            >
              Continue in Ask
            </button>
          </div>
        </div>
      )}
      {meetings.length === 0 ? (
        <div className="empty-state">
          <BrandMark size={56} />
          <h3>No meetings yet</h3>
          <p>Start a recording and MINT will transcribe it live and save it to your folder.</p>
        </div>
      ) : searchResults !== null ? (
        searching && searchResults.length === 0 ? (
          <p className="list-message">Searching…</p>
        ) : searchResults.length === 0 ? (
          <p className="list-message">No meetings match “{searchQuery.trim()}”.</p>
        ) : (
          <div className="meeting-section">
            <div className="meeting-section-header">
              <span className="meeting-section-label">Search results</span>
              <span className="meeting-section-count">{searchResults.length}</span>
            </div>
            <div className="meeting-section-body">
              {searchResults.map((meeting) => (
                <MeetingCard
                  key={meeting.id}
                  meeting={meeting}
                  availableTags={availableTags}
                  onClick={() => onSelectMeeting(meeting.id, searchQuery.trim())}
                  onDelete={handleDeleteMeeting}
                  onToggleTag={handleToggleTag}
                />
              ))}
            </div>
          </div>
        )
      ) : (
        allGroups.map(({ section, name, isCustom, meetings: sectionMeetings }) => {
          const isCollapsed = collapsed[section] ?? false
          const isDragOver = dragOverSection === section

          return (
            <div
              key={section}
              className={`meeting-section ${isDragOver ? 'drag-over' : ''}`}
              onDragEnter={(e) => handleSectionDragEnter(e, section)}
              onDragOver={handleSectionDragOver}
              onDragLeave={() => handleSectionDragLeave(section)}
              onDrop={(e) => handleSectionDrop(e, section)}
            >
              <div className="meeting-section-header">
                <button
                  className="meeting-section-toggle"
                  onClick={() => toggleCollapse(section)}
                  aria-expanded={!isCollapsed}
                  aria-label={name}
                >
                  <span className={`section-chevron ${isCollapsed ? 'collapsed' : ''}`} />
                </button>
                {editingSection === section ? (
                  <input
                    className="section-rename-input"
                    value={editValue}
                    onChange={(e) => setEditValue(e.target.value)}
                    onBlur={commitRename}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitRename()
                      if (e.key === 'Escape') setEditingSection(null)
                    }}
                    autoFocus
                    aria-label="Section name"
                  />
                ) : (
                  <button
                    type="button"
                    className="meeting-section-label"
                    onClick={() => startRename(section, name)}
                    title="Rename section"
                  >
                    {name}
                  </button>
                )}
                <span className="meeting-section-count">{sectionMeetings.length}</span>
                {isCustom && (
                  <button
                    className="section-delete-button"
                    onClick={() => deleteCustomSection(section)}
                    title="Delete section"
                    aria-label="Delete section"
                  >
                    ✕
                  </button>
                )}
              </div>
              {!isCollapsed && (
                <div className="meeting-section-body">
                  {sectionMeetings.length === 0 && (
                    <p className="section-drop-hint">Drag meetings here</p>
                  )}
                  {sectionMeetings.map((meeting) => (
                    <MeetingCard
                      key={meeting.id}
                      meeting={meeting}
                      availableTags={availableTags}
                      onClick={() => onSelectMeeting(meeting.id)}
                      onDelete={handleDeleteMeeting}
                      onToggleTag={handleToggleTag}
                    />
                  ))}
                </div>
              )}
            </div>
          )
        })
      )}
    </div>
  )
}
