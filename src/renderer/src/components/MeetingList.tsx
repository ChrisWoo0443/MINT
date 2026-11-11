import { useEffect, useMemo, useRef, useState } from 'react'
import { MeetingCard } from './MeetingCard'
import { canDropOnDateGroup, groupMeetings, visibleMeetingIds } from '../lib/meeting-groups'
import type { Library, LibraryMeeting } from '../lib/use-library'

export interface MeetingListProps {
  library: Library
  sectionFilter: string | null
  selectedMeetingId: string | null
  recordingMeetingId: string | null
  isRecording: boolean
  canRecord: boolean
  startError: string | null
  searchQuery: string
  onSearchQueryChange: (q: string) => void
  onAsk: () => void
  asking: boolean
  askError: string | null
  onSelectMeeting: (meetingId: string, searchQuery?: string) => void
  onStartRecording: () => void
  onStopRecording: () => void
  onMeetingContextMenu?: (meetingId: string) => void
  searchInputRef?: React.Ref<HTMLInputElement>
  onVisibleIdsChange?: (meetingIds: string[]) => void
}

export function MeetingList({
  library,
  sectionFilter,
  selectedMeetingId,
  recordingMeetingId,
  isRecording,
  canRecord,
  startError,
  searchQuery,
  onSearchQueryChange,
  onAsk,
  asking,
  askError,
  onSelectMeeting,
  onStartRecording,
  onStopRecording,
  onMeetingContextMenu,
  searchInputRef,
  onVisibleIdsChange
}: MeetingListProps): React.JSX.Element {
  const { meetings, customSections, sectionAssignments, sectionNames, collapsed } = library
  const [editingSection, setEditingSection] = useState<string | null>(null)
  const [editValue, setEditValue] = useState('')
  const [dragOverSection, setDragOverSection] = useState<string | null>(null)
  const [searchResults, setSearchResults] = useState<LibraryMeeting[] | null>(null)
  const [searching, setSearching] = useState(false)
  const dragCounters = useRef(new Map<string, number>())

  useEffect(() => {
    const trimmed = searchQuery.trim()
    if (!trimmed) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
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

  const groups = useMemo(
    () =>
      groupMeetings(meetings, {
        customSections,
        sectionAssignments,
        sectionNames,
        filterSectionId: sectionFilter
      }),
    [meetings, customSections, sectionAssignments, sectionNames, sectionFilter]
  )

  const visibleIds = useMemo(
    () =>
      searchResults !== null
        ? searchResults.map((meeting) => meeting.id)
        : visibleMeetingIds(groups, collapsed),
    [searchResults, groups, collapsed]
  )
  useEffect(() => {
    onVisibleIdsChange?.(visibleIds)
  }, [visibleIds, onVisibleIdsChange])

  const startRename = (section: string, currentName: string): void => {
    setEditingSection(section)
    setEditValue(currentName)
  }

  const commitRename = (): void => {
    if (!editingSection) return
    library.renameSection(editingSection, editValue)
    setEditingSection(null)
  }

  const handleDragEnter = (e: React.DragEvent, section: string): void => {
    e.preventDefault()
    const counters = dragCounters.current
    counters.set(section, (counters.get(section) || 0) + 1)
    setDragOverSection(section)
  }

  const handleDragOver = (e: React.DragEvent): void => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
  }

  const handleDragLeave = (section: string): void => {
    const counters = dragCounters.current
    const count = (counters.get(section) || 1) - 1
    counters.set(section, count)
    if (count <= 0) {
      counters.delete(section)
      setDragOverSection((prev) => (prev === section ? null : prev))
    }
  }

  const handleDrop = (e: React.DragEvent, section: string): void => {
    e.preventDefault()
    dragCounters.current.clear()
    setDragOverSection(null)
    const meetingId = e.dataTransfer.getData('application/x-mint-meeting')
    // The dragged id is only readable on drop, so the section rule is checked here.
    if (!meetingId || !canDropOnDateGroup(meetingId, sectionAssignments, customSections)) return
    library.moveMeeting(meetingId, section)
  }

  const renderCard = (meeting: LibraryMeeting, query?: string): React.JSX.Element => (
    <MeetingCard
      key={meeting.id}
      meeting={meeting}
      availableTags={library.tags}
      selected={meeting.id === selectedMeetingId}
      isLive={isRecording && meeting.id === recordingMeetingId}
      onClick={() => onSelectMeeting(meeting.id, query)}
      onContextMenu={
        onMeetingContextMenu
          ? (e) => {
              e.preventDefault()
              onMeetingContextMenu(meeting.id)
            }
          : undefined
      }
    />
  )

  const renderGroups = (): React.ReactNode => {
    if (meetings.length === 0) {
      return <p className="list-message">No meetings yet. Record one to get started.</p>
    }
    if (searchResults !== null) {
      if (searching && searchResults.length === 0) {
        return <p className="list-message">Searching…</p>
      }
      if (searchResults.length === 0) {
        return <p className="list-message">No meetings match “{searchQuery.trim()}”.</p>
      }
      return (
        <div className="meeting-section">
          <div className="meeting-section-header">
            <span className="meeting-section-label">Search results</span>
            <span className="meeting-section-count">{searchResults.length}</span>
          </div>
          <div className="meeting-section-body">
            {searchResults.map((meeting) => renderCard(meeting, searchQuery.trim()))}
          </div>
        </div>
      )
    }
    if (groups.length === 0) {
      return <p className="list-message">Drag meetings onto this section to add them.</p>
    }
    // Date-group drag only applies to the unfiltered list.
    const acceptsDrops = sectionFilter === null
    return groups.map(({ section, name, meetings: groupMeetingsList }) => {
      const isCollapsed = collapsed[section] ?? false
      const dropHandlers = acceptsDrops
        ? {
            onDragEnter: (e: React.DragEvent) => handleDragEnter(e, section),
            onDragOver: handleDragOver,
            onDragLeave: () => handleDragLeave(section),
            onDrop: (e: React.DragEvent) => handleDrop(e, section)
          }
        : {}
      return (
        <div
          key={section}
          className={`meeting-section ${dragOverSection === section ? 'drag-over' : ''}`}
          {...dropHandlers}
        >
          <div className="meeting-section-header">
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
                className="meeting-section-toggle"
                aria-expanded={!isCollapsed}
                // The second click of a double-click renames instead of toggling again.
                onClick={(e) => {
                  if (e.detail <= 1) library.toggleCollapse(section)
                }}
                onDoubleClick={() => startRename(section, name)}
                onKeyDown={(e) => {
                  if (e.key === 'F2') {
                    e.preventDefault()
                    startRename(section, name)
                  }
                }}
                title="Double-click or press F2 to rename"
              >
                <span
                  className={`section-chevron ${isCollapsed ? 'collapsed' : ''}`}
                  aria-hidden="true"
                />
                <span className="meeting-section-label">{name}</span>
              </button>
            )}
            <span className="meeting-section-count">{groupMeetingsList.length}</span>
          </div>
          {!isCollapsed && (
            <div className="meeting-section-body">
              {groupMeetingsList.map((meeting) => renderCard(meeting))}
            </div>
          )}
        </div>
      )
    })
  }

  return (
    <div className="meeting-list-pane">
      <div className="meeting-search">
        <input
          ref={searchInputRef}
          type="search"
          aria-label="Search meetings"
          maxLength={4000}
          placeholder="Search meetings…"
          value={searchQuery}
          onChange={(e) => onSearchQueryChange(e.target.value)}
          title="Search (⌘F)"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) onAsk()
            // Clearing the query also dismisses an open quick answer.
            if (e.key === 'Escape' && searchQuery) {
              e.preventDefault()
              onSearchQueryChange('')
            }
          }}
        />
        <button
          type="button"
          className="ask-ai-button"
          onClick={onAsk}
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
      <div className="meeting-list-scroll">{renderGroups()}</div>
      <div className="meeting-list-footer">
        {!canRecord && (
          <p className="settings-hint">
            To record, add a Deepgram API key in Settings or switch to the Local provider.
          </p>
        )}
        <div role="alert">
          {startError && <p className="error callout callout-error">{startError}</p>}
        </div>
        {isRecording ? (
          <button className="stop-button" onClick={onStopRecording}>
            Stop
          </button>
        ) : (
          <button
            className="record-button"
            title="Record (⌘R)"
            onClick={onStartRecording}
            disabled={!canRecord}
          >
            Record
          </button>
        )}
      </div>
    </div>
  )
}
