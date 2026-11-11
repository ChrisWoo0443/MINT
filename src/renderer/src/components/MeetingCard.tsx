import { useRef } from 'react'
import type { TagDefinition } from '../../../shared/api-types'
import type { LibraryMeeting } from '../lib/use-library'

const VISIBLE_TAG_COUNT = 2

export interface MeetingCardProps {
  meeting: LibraryMeeting
  availableTags: TagDefinition[]
  selected: boolean
  isLive: boolean
  onClick: () => void
  onContextMenu?: (e: React.MouseEvent) => void
}

export function MeetingCard({
  meeting,
  availableTags,
  selected,
  isLive,
  onClick,
  onContextMenu
}: MeetingCardProps): React.JSX.Element {
  const startedAt = new Date(meeting.startedAt)
  const when = startedAt.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  })
  const duration = meeting.endedAt
    ? formatDuration(startedAt, new Date(meeting.endedAt))
    : 'In progress'

  const meetingTags = meeting.tags ?? []
  const assignedTags = availableTags.filter((tag) => meetingTags.includes(tag.id))
  const hiddenTagCount = assignedTags.length - VISIBLE_TAG_COUNT

  const didDrag = useRef(false)
  const cardRef = useRef<HTMLDivElement>(null)

  const handleDragStart = (e: React.DragEvent): void => {
    didDrag.current = true
    e.dataTransfer.setData('application/x-mint-meeting', meeting.id)
    e.dataTransfer.effectAllowed = 'move'
    cardRef.current?.classList.add('dragging')
  }

  const handleDragEnd = (): void => {
    cardRef.current?.classList.remove('dragging')
    requestAnimationFrame(() => {
      didDrag.current = false
    })
  }

  const handleClick = (): void => {
    if (didDrag.current) return
    onClick()
  }

  return (
    <div
      className={`meeting-card ${selected ? 'selected' : ''}`}
      ref={cardRef}
      draggable
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onClick={handleClick}
      onContextMenu={onContextMenu}
    >
      {/* Keyboard activation fires a click that bubbles to the card's onClick. */}
      <button
        type="button"
        className="meeting-card-title"
        aria-current={selected ? 'true' : undefined}
      >
        {meeting.title}
      </button>
      <div className="meeting-card-meta">
        {isLive ? (
          <>
            <span className="live-dot" aria-hidden="true" />
            <span>Recording</span>
          </>
        ) : (
          <span>
            {when} · {duration}
          </span>
        )}
      </div>
      {!isLive && meeting.status !== 'completed' && (
        <div className={`meeting-card-status status-${meeting.status}`}>
          {meeting.status === 'processing' ? 'Generating notes…' : meeting.status}
        </div>
      )}
      {assignedTags.length > 0 && (
        <div className="meeting-card-tags">
          {assignedTags.slice(0, VISIBLE_TAG_COUNT).map((tag) => (
            <span
              key={tag.id}
              className="tag-label"
              style={{ '--tag-color': tag.color } as React.CSSProperties}
            >
              <span className="tag-dot" style={{ background: tag.color }} />
              {tag.name}
            </span>
          ))}
          {hiddenTagCount > 0 && <span className="tag-overflow">+{hiddenTagCount}</span>}
        </div>
      )}
    </div>
  )
}

function formatDuration(start: Date, end: Date): string {
  const totalSeconds = Math.round((end.getTime() - start.getTime()) / 1000)
  if (totalSeconds < 60) return `${totalSeconds}s`
  const minutes = Math.round(totalSeconds / 60)
  if (minutes < 60) return `${minutes}m`
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`
}
