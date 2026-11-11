import { useEffect, useRef, useState } from 'react'

interface TagDefinition {
  id: string
  name: string
  color: string
}

interface TagPickerProps {
  tags: TagDefinition[]
  selectedTagIds: string[]
  onToggleTag: (tagId: string) => void
}

export function TagPicker({
  tags,
  selectedTagIds,
  onToggleTag
}: TagPickerProps): React.JSX.Element {
  const [isOpen, setIsOpen] = useState(false)
  const pickerRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent): void => {
      if (pickerRef.current && !pickerRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    const handleEscape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setIsOpen(false)
        triggerRef.current?.focus()
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside)
      document.addEventListener('keydown', handleEscape)
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [isOpen])

  return (
    <div className="tag-picker" ref={pickerRef}>
      <button
        ref={triggerRef}
        className="tag-picker-button"
        aria-expanded={isOpen}
        onClick={(e) => {
          e.stopPropagation()
          setIsOpen(!isOpen)
        }}
        title="Manage tags"
        aria-label="Manage tags"
      >
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path
            d="M2.5 3.5v3.6a1 1 0 0 0 .3.7l5.4 5.4a1 1 0 0 0 1.4 0l3.6-3.6a1 1 0 0 0 0-1.4L7.8 2.8a1 1 0 0 0-.7-.3H3.5a1 1 0 0 0-1 1z"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <circle cx="5.5" cy="5.5" r="1.1" fill="currentColor" />
        </svg>
      </button>
      {isOpen && (
        <div className="tag-picker-dropdown" onClick={(e) => e.stopPropagation()}>
          <p className="tag-picker-heading">Tags</p>
          {tags.map((tag) => {
            const isSelected = selectedTagIds.includes(tag.id)
            return (
              <button
                key={tag.id}
                className={`tag-picker-option ${isSelected ? 'selected' : ''}`}
                aria-pressed={isSelected}
                onClick={(e) => {
                  e.stopPropagation()
                  onToggleTag(tag.id)
                }}
              >
                <span
                  className="tag-dot"
                  style={{ '--tag-color': tag.color } as React.CSSProperties}
                />
                <span className="tag-option-name">{tag.name}</span>
                {isSelected && (
                  <span className="tag-check" aria-hidden="true">
                    ✓
                  </span>
                )}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
