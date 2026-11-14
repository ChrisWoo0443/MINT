import { useState } from 'react'
import { BrandMark } from './BrandMark'
import { PopoverMenu } from './PopoverMenu'
import type { Library } from '../lib/use-library'
import { useRecordingClock } from '../lib/recording-clock'

type SidebarView = 'meetings' | 'ask' | 'settings'

const FOLDER_MENU_WIDTH = 170

interface SidebarProps {
  view: SidebarView
  sectionFilter: string | null
  library: Library
  isRecording: boolean
  recordingStartedAt: number | null
  onNavigate: (view: SidebarView) => void
  onSelectSection: (sectionId: string | null) => void
  onDeleteSection: (sectionId: string) => void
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
  onDeleteSection,
  renamingSectionId,
  onRenamingChange
}: SidebarProps): React.JSX.Element {
  const [folderMenu, setFolderMenu] = useState<{ sectionId: string; x: number; y: number } | null>(
    null
  )
  const closeFolderMenu = (returnFocus: boolean): void => {
    if (returnFocus && folderMenu) {
      document
        .querySelector<HTMLButtonElement>(
          `.sidebar-folder-options[data-folder-id="${folderMenu.sectionId}"]`
        )
        ?.focus()
    }
    setFolderMenu(null)
  }

  const [editValue, setEditValue] = useState('')
  const [renameTarget, setRenameTarget] = useState<string | null>(null)
  const [dragOverSectionId, setDragOverSectionId] = useState<string | null>(null)
  const recordingClock = useRecordingClock(isRecording, recordingStartedAt)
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
                <div className="sidebar-folder-rename">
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
                </div>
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
                  onContextMenu={(e) => {
                    e.preventDefault()
                    setFolderMenu({ sectionId: section.id, x: e.clientX, y: e.clientY })
                  }}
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
              {renamingSectionId !== section.id && (
                <button
                  type="button"
                  className="sidebar-folder-options"
                  data-folder-id={section.id}
                  aria-label={`Folder options: ${section.name}`}
                  aria-haspopup="menu"
                  aria-expanded={folderMenu?.sectionId === section.id}
                  title="Rename or delete folder"
                  onClick={(e) => {
                    if (folderMenu?.sectionId === section.id) return closeFolderMenu(false)
                    const rect = e.currentTarget.getBoundingClientRect()
                    setFolderMenu({
                      sectionId: section.id,
                      x: rect.right - FOLDER_MENU_WIDTH,
                      y: rect.bottom + 4
                    })
                  }}
                >
                  ⋯
                </button>
              )}
            </li>
          )
        })}
      </ul>
      {folderMenu && (
        <PopoverMenu
          key={folderMenu.sectionId}
          label="Folder options"
          x={folderMenu.x}
          y={folderMenu.y}
          toggleSelector=".sidebar-folder-options"
          onClose={closeFolderMenu}
          entries={[
            {
              kind: 'item',
              label: 'Rename',
              onSelect: () => onRenamingChange(folderMenu.sectionId)
            },
            {
              kind: 'item',
              label: 'Delete Folder…',
              danger: true,
              onSelect: () => onDeleteSection(folderMenu.sectionId)
            }
          ]}
        />
      )}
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
