import { useEffect, useMemo, useState } from 'react'
import { MeetingCard } from './MeetingCard'
import { groupMeetings, visibleMeetingIds } from '../lib/meeting-groups'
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
  const { meetings, sectionAssignments } = library
  const [searchResults, setSearchResults] = useState<LibraryMeeting[] | null>(null)
  const [searching, setSearching] = useState(false)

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
    () => groupMeetings(meetings, { sectionAssignments, filterSectionId: sectionFilter }),
    [meetings, sectionAssignments, sectionFilter]
  )

  const visibleIds = useMemo(
    () =>
      searchResults !== null
        ? searchResults.map((meeting) => meeting.id)
        : visibleMeetingIds(groups),
    [searchResults, groups]
  )
  useEffect(() => {
    onVisibleIdsChange?.(visibleIds)
  }, [visibleIds, onVisibleIdsChange])

  const renderCard = (
    meeting: LibraryMeeting,
    groupKey?: string,
    query?: string
  ): React.JSX.Element => (
    <MeetingCard
      key={meeting.id}
      meeting={meeting}
      groupKey={groupKey}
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
        <section className="meeting-group">
          <h3 className="meeting-group-heading">
            {searchResults.length === 1 ? '1 result' : `${searchResults.length} results`}
          </h3>
          {searchResults.map((meeting) => renderCard(meeting, undefined, searchQuery.trim()))}
        </section>
      )
    }
    if (groups.length === 0) {
      return <p className="list-message">Drag meetings onto this section to add them.</p>
    }
    return groups.map((group) => (
      <section key={group.key} className="meeting-group">
        <h3 className="meeting-group-heading">{group.label}</h3>
        {group.meetings.map((meeting) => renderCard(meeting, group.key))}
      </section>
    ))
  }

  return (
    <div className="meeting-list-pane">
      <div className="meeting-search">
        <input
          ref={searchInputRef}
          type="search"
          aria-label="Search meetings"
          maxLength={4000}
          placeholder="Search or ask AI…"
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
        {searchQuery.trim() && (
          <button
            type="button"
            className="ask-ai-button"
            title="Ask AI (⌘↵)"
            onClick={onAsk}
            disabled={asking}
          >
            Ask AI
          </button>
        )}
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
