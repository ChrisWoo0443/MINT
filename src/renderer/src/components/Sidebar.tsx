import { useEffect, useRef, useState } from 'react'
import { BrandMark } from './BrandMark'
import type { Library } from '../lib/use-library'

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
  // Folder options live in an in-app menu: native popups did not show on macOS 27.
  const [folderMenu, setFolderMenu] = useState<{ sectionId: string; x: number; y: number } | null>(
    null
  )
  const folderMenuRef = useRef<HTMLDivElement>(null)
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
  const openFolderMenu = (sectionId: string, x: number, y: number): void =>
    setFolderMenu({
      sectionId,
      x: Math.max(8, Math.min(x, window.innerWidth - FOLDER_MENU_WIDTH - 8)),
      y
    })

  useEffect(() => {
    if (!folderMenu) return
    folderMenuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus()
    const closeOnOutsidePointer = (event: PointerEvent): void => {
      const target = event.target as Element
      // The ⋯ button toggles the menu itself.
      if (folderMenuRef.current?.contains(target) || target.closest('.sidebar-folder-options')) {
        return
      }
      setFolderMenu(null)
    }
    const close = (): void => setFolderMenu(null)
    document.addEventListener('pointerdown', closeOnOutsidePointer)
    window.addEventListener('blur', close)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer)
      window.removeEventListener('blur', close)
      window.removeEventListener('resize', close)
    }
  }, [folderMenu])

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
                    openFolderMenu(section.id, e.clientX, e.clientY)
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
                    openFolderMenu(section.id, rect.right - FOLDER_MENU_WIDTH, rect.bottom + 4)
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
        <div
          ref={folderMenuRef}
          className="folder-menu"
          role="menu"
          aria-label="Folder options"
          style={{ left: folderMenu.x, top: folderMenu.y }}
          onKeyDown={(e) => {
            if (e.key === 'Escape' || e.key === 'Tab') {
              e.preventDefault()
              closeFolderMenu(true)
            }
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              const items = [
                ...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')
              ]
              const current = items.indexOf(document.activeElement as HTMLButtonElement)
              const step = e.key === 'ArrowDown' ? 1 : -1
              items[(current + step + items.length) % items.length]?.focus()
            }
          }}
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const { sectionId } = folderMenu
              setFolderMenu(null)
              onRenamingChange(sectionId)
            }}
          >
            Rename
          </button>
          <button
            type="button"
            role="menuitem"
            className="folder-menu-danger"
            onClick={() => {
              const { sectionId } = folderMenu
              setFolderMenu(null)
              onDeleteSection(sectionId)
            }}
          >
            Delete Folder…
          </button>
        </div>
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
