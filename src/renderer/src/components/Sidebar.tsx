import { useEffect, useState } from 'react'
import { BrandMark } from './BrandMark'
import type { Library } from '../lib/use-library'

type SidebarView = 'meetings' | 'ask' | 'settings'

interface SidebarProps {
  view: SidebarView
  sectionFilter: string | null
  library: Library
  isRecording: boolean
  recordingStartedAt: number | null
  onNavigate: (view: SidebarView) => void
  onSelectSection: (sectionId: string | null) => void
  onSectionContextMenu?: (sectionId: string) => void
  renamingSectionId: string | null
  onRenamingChange: (sectionId: string | null) => void
}

export function Sidebar({
  view,
  sectionFilter,
  library,
  isRecording,
  recordingStartedAt,
  onNavigate,
  onSelectSection,
  onSectionContextMenu,
  renamingSectionId,
  onRenamingChange
}: SidebarProps): React.JSX.Element {
  const [editValue, setEditValue] = useState('')
  const [renameTarget, setRenameTarget] = useState<string | null>(null)
  const [dragOverSectionId, setDragOverSectionId] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!isRecording) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [isRecording])
  const recordingSeconds =
    recordingStartedAt === null ? 0 : Math.max(0, Math.floor((now - recordingStartedAt) / 1000))
  const recordingClock = `${String(Math.floor(recordingSeconds / 60)).padStart(2, '0')}:${String(
    recordingSeconds % 60
  ).padStart(2, '0')}`
  const displayName = localStorage.getItem('displayName') || 'You'

  const navItem = (target: SidebarView, label: string, isCurrent: boolean): React.JSX.Element => (
    <button
      className={`nav-item nav-${target} ${isCurrent ? 'active' : ''}`}
      aria-current={isCurrent ? 'page' : undefined}
      onClick={() => onNavigate(target)}
    >
      {label}
    </button>
  )

  // Rename can start here or from App (Task 6's context menu), so seed the field from the prop.
  if (renamingSectionId !== renameTarget) {
    setRenameTarget(renamingSectionId)
    setEditValue(
      library.customSections.find((section) => section.id === renamingSectionId)?.name ?? ''
    )
  }

  const commitRename = (): void => {
    if (!renamingSectionId) return
    library.renameSection(renamingSectionId, editValue)
    onRenamingChange(null)
  }

  return (
    <nav className="sidebar" aria-label="Main">
      <div className="sidebar-brand">
        <BrandMark size={26} />
        <span className="sidebar-brand-name">MINT</span>
      </div>
      <div className="sidebar-nav">
        {navItem('meetings', 'Meetings', view === 'meetings' && sectionFilter === null)}
        {navItem('ask', 'Ask', view === 'ask')}
      </div>
      {isRecording && (
        <button
          className="nav-recording"
          aria-label="Recording, return to live view"
          onClick={() => onNavigate('meetings')}
        >
          <span className="live-dot" aria-hidden="true" />
          <span className="nav-recording-time">{recordingClock}</span>
        </button>
      )}
      <div className="sidebar-sections-header">
        <h2 id="sidebar-sections-heading" className="sidebar-heading">
          Folders
        </h2>
        <button
          className="sidebar-add-section"
          aria-label="New folder"
          title="New folder"
          onClick={() => onRenamingChange(library.addSection())}
        >
          +
        </button>
      </div>
      <ul className="sidebar-sections" aria-labelledby="sidebar-sections-heading">
        {library.customSections.map((section) => {
          const isCurrent = view === 'meetings' && sectionFilter === section.id
          return (
            <li key={section.id} className="sidebar-folder">
              {renamingSectionId === section.id ? (
                <input
                  className="section-rename-input"
                  value={editValue}
                  onChange={(e) => setEditValue(e.target.value)}
                  onBlur={commitRename}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitRename()
                    if (e.key === 'Escape') onRenamingChange(null)
                  }}
                  autoFocus
                  onFocus={(e) => e.currentTarget.select()}
                  aria-label="Folder name"
                />
              ) : (
                <button
                  className={`sidebar-section${isCurrent ? ' active' : ''}${dragOverSectionId === section.id ? ' drag-over' : ''}`}
                  aria-current={isCurrent ? 'page' : undefined}
                  onClick={() => onSelectSection(section.id)}
                  onDoubleClick={() => onRenamingChange(section.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'F2') {
                      e.preventDefault()
                      onRenamingChange(section.id)
                    }
                  }}
                  onContextMenu={
                    onSectionContextMenu
                      ? (e) => {
                          e.preventDefault()
                          onSectionContextMenu(section.id)
                        }
                      : undefined
                  }
                  onDragEnter={(e) => {
                    e.preventDefault()
                    setDragOverSectionId(section.id)
                  }}
                  onDragOver={(e) => {
                    e.preventDefault()
                    e.dataTransfer.dropEffect = 'move'
                  }}
                  onDragLeave={() =>
                    setDragOverSectionId((current) => (current === section.id ? null : current))
                  }
                  onDrop={(e) => {
                    e.preventDefault()
                    setDragOverSectionId(null)
                    const meetingId = e.dataTransfer.getData('application/x-mint-meeting')
                    if (meetingId) library.moveMeeting(meetingId, section.id)
                  }}
                >
                  {section.name}
                </button>
              )}
              {renamingSectionId !== section.id && onSectionContextMenu && (
                <button
                  type="button"
                  className="sidebar-folder-options"
                  aria-label={`Folder options: ${section.name}`}
                  title="Rename or delete folder"
                  onClick={() => onSectionContextMenu(section.id)}
                >
                  ⋯
                </button>
              )}
            </li>
          )
        })}
      </ul>
      <div className="sidebar-footer">
        <span className="sidebar-avatar" aria-hidden="true">
          {displayName.trim().charAt(0).toUpperCase()}
        </span>
        <span className="sidebar-user">{displayName}</span>
        <button
          className={`sidebar-settings${view === 'settings' ? ' active' : ''}`}
          aria-label="Settings"
          title="Settings (⌘3)"
          aria-current={view === 'settings' ? 'page' : undefined}
          onClick={() => onNavigate('settings')}
        ></button>
      </div>
    </nav>
  )
}
