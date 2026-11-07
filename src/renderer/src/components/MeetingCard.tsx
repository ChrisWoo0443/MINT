import { useRef } from 'react'
import { TagPicker } from './TagPicker'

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

interface MeetingCardProps {
  meeting: Meeting
  availableTags: TagDefinition[]
  onClick: () => void
  onDelete: (meetingId: string) => void
  onToggleTag: (meetingId: string, tagId: string) => void
}

export function MeetingCard({
  meeting,
  availableTags,
  onClick,
  onDelete,
  onToggleTag
}: MeetingCardProps): React.JSX.Element {
  const startedAt = new Date(meeting.startedAt)
  const day = startedAt.getDate()
  const month = startedAt.toLocaleDateString(undefined, { month: 'short' })
  const time = startedAt.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
  const duration = meeting.endedAt
    ? formatDuration(new Date(meeting.startedAt), new Date(meeting.endedAt))
    : 'In progress'

  const meetingTags = meeting.tags ?? []
  const assignedTags = availableTags.filter((t) => meetingTags.includes(t.id))

  const didDrag = useRef(false)

  const handleDelete = async (e: React.MouseEvent): Promise<void> => {
    e.stopPropagation()
    const confirmed = await window.mintAPI.confirm({
      message: `Delete “${meeting.title}”?`,
      detail: 'Its transcript and notes will be permanently deleted.',
      confirmLabel: 'Delete Meeting'
    })
    if (confirmed) onDelete(meeting.id)
  }

  const cardRef = useRef<HTMLDivElement>(null)

  const handleDragStart = (e: React.DragEvent): void => {
    didDrag.current = true
    e.dataTransfer.setData('application/x-mint-meeting', meeting.id)
    e.dataTransfer.effectAllowed = 'move'
    // Use the full card as the drag ghost
    if (cardRef.current) {
      const rect = cardRef.current.getBoundingClientRect()
      const offsetX = e.clientX - rect.left
      const offsetY = e.clientY - rect.top
      e.dataTransfer.setDragImage(cardRef.current, offsetX, offsetY)
      cardRef.current.classList.add('dragging')
    }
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
    <div className="meeting-card" ref={cardRef} onClick={handleClick}>
      <div
        className="drag-handle"
        draggable
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        title="Drag to move"
      >
        <span className="drag-dots" />
      </div>
      <div className="meeting-card-date" aria-hidden="true">
        <span className="meeting-card-month">{month}</span>
        <span className="meeting-card-day">{day}</span>
      </div>
      <div className="meeting-card-header">
        <h3>
          {/* Keyboard activation fires a click that bubbles to the card's onClick. */}
          <button type="button" className="meeting-card-title">
            {meeting.title}
          </button>
        </h3>
        <div className="meeting-card-meta">
          <span>{time}</span>
          <span>{duration}</span>
          {meeting.status !== 'completed' && (
            <span className={`status-badge status-${meeting.status}`}>{meeting.status}</span>
          )}
        </div>
      </div>
      <div className="meeting-card-tags">
        {assignedTags.map((tag) => (
          <span key={tag.id} className="tag-label">
            <span className="tag-dot" style={{ background: tag.color }} />
            {tag.name}
          </span>
        ))}
      </div>
      <div className="meeting-card-actions">
        <TagPicker
          tags={availableTags}
          selectedTagIds={meetingTags}
          onToggleTag={(tagId) => onToggleTag(meeting.id, tagId)}
        />
        <button
          className="delete-button icon-button"
          onClick={handleDelete}
          title="Delete meeting"
          aria-label="Delete meeting"
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path
              d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.2a1 1 0 0 0 1 .9h3.8a1 1 0 0 0 1-.9l.6-8.2"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>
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
