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

interface SectionOption {
  id: string
  name: string
}

interface MeetingCardProps {
  meeting: Meeting
  availableTags: TagDefinition[]
  moveTargets: SectionOption[]
  currentSectionId: string | undefined
  onClick: () => void
  onDelete: (meetingId: string) => void
  onToggleTag: (meetingId: string, tagId: string) => void
  onMove: (meetingId: string, sectionId: string | null) => void
}

export function MeetingCard({
  meeting,
  availableTags,
  moveTargets,
  currentSectionId,
  onClick,
  onDelete,
  onToggleTag,
  onMove
}: MeetingCardProps): React.JSX.Element {
  const date = new Date(meeting.startedAt).toLocaleDateString()
  const duration = meeting.endedAt
    ? formatDuration(new Date(meeting.startedAt), new Date(meeting.endedAt))
    : 'In progress'

  const meetingTags = meeting.tags ?? []
  const selectedMoveTarget = moveTargets.some((section) => section.id === currentSectionId)
    ? currentSectionId
    : ''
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
      <div className="meeting-card-header">
        <div className="meeting-card-tags">
          {assignedTags.map((tag) => (
            <span key={tag.id} className="tag-label">
              <span className="tag-dot" style={{ background: tag.color }} />
              {tag.name}
            </span>
          ))}
        </div>
        <h3>
          {/* Keyboard activation fires a click that bubbles to the card's onClick. */}
          <button type="button" className="meeting-card-title">
            {meeting.title}
          </button>
        </h3>
      </div>
      <p>{date}</p>
      <p>{duration}</p>
      <span className={`status-badge status-${meeting.status}`}>{meeting.status}</span>
      {moveTargets.length > 0 && (
        <select
          className="meeting-card-move"
          aria-label="Move to section"
          value={selectedMoveTarget}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => onMove(meeting.id, e.target.value || null)}
        >
          <option value="">By date</option>
          {moveTargets.map((section) => (
            <option key={section.id} value={section.id}>
              {section.name}
            </option>
          ))}
        </select>
      )}
      <TagPicker
        tags={availableTags}
        selectedTagIds={meetingTags}
        onToggleTag={(tagId) => onToggleTag(meeting.id, tagId)}
      />
      <button
        className="delete-button"
        onClick={handleDelete}
        title="Delete meeting"
        aria-label="Delete meeting"
      >
        ✕
      </button>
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
