import { useRef } from 'react'
import type { MenuPosition, TagDefinition } from '../../../shared/api-types'
import type { LibraryMeeting } from '../lib/use-library'
import { formatMeetingLength, meetingWhen } from '../lib/meeting-groups'

const VISIBLE_TAG_COUNT = 3
const STATUS_LABELS: Record<string, string> = {
  processing: 'Generating notes…',
  failed: 'Failed',
  recording: 'Interrupted'
}

export interface MeetingCardProps {
  meeting: LibraryMeeting
  availableTags: TagDefinition[]
  selected: boolean
  isLive: boolean
  /** The date heading this row sits under; search results pass nothing and get the full date. */
  groupKey?: string
  onClick: () => void
  onContextMenu?: (e: React.MouseEvent) => void
  /** Opens the meeting menu from the row's ⋯ button, placed under it. */
  onOptions?: (position: MenuPosition) => void
}

export function MeetingCard({
  meeting,
  availableTags,
  selected,
  isLive,
  groupKey = 'search',
  onClick,
  onContextMenu,
  onOptions
}: MeetingCardProps): React.JSX.Element {
  const when = [
    meetingWhen(meeting.startedAt, groupKey),
    meeting.endedAt ? formatMeetingLength(meeting.startedAt, meeting.endedAt) : null
  ]
    .filter(Boolean)
    .join(' · ')
  const statusLabel =
    meeting.status === 'completed' ? null : (STATUS_LABELS[meeting.status] ?? meeting.status)

  const meetingTags = meeting.tags ?? []
  const assignedTags = availableTags.filter((tag) => meetingTags.includes(tag.id))
  const tagNames = assignedTags.map((tag) => tag.name).join(', ')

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
        <span className="meeting-card-title-text">{meeting.title}</span>
      </button>
      <div className="meeting-card-meta">
        {isLive ? (
          <>
            <span className="live-dot" aria-hidden="true" />
            <span>Recording</span>
          </>
        ) : statusLabel ? (
          <span>
            <span className={`status-${meeting.status}`}>{statusLabel}</span>
            {` · ${when}`}
          </span>
        ) : (
          <span>{when}</span>
        )}
      </div>
      {assignedTags.length > 0 && (
        <span className="meeting-card-tags" title={tagNames}>
          {assignedTags.slice(0, VISIBLE_TAG_COUNT).map((tag) => (
            <span
              key={tag.id}
              className="tag-dot"
              style={{ '--tag-color': tag.color } as React.CSSProperties}
            />
          ))}
          <span className="visually-hidden">{`Tags: ${tagNames}`}</span>
        </span>
      )}
      {onOptions && (
        <button
          type="button"
          className="meeting-card-options"
          aria-label={`Meeting options: ${meeting.title}`}
          aria-haspopup="menu"
          title="More options"
          onClick={(event) => {
            // Opening the menu shouldn't also open the meeting.
            event.stopPropagation()
            const rect = event.currentTarget.getBoundingClientRect()
            onOptions({ x: Math.round(rect.left), y: Math.round(rect.bottom + 4) })
          }}
        >
          ⋯
        </button>
      )}
    </div>
  )
}
