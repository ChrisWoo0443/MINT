import { useEffect, useLayoutEffect, useRef, useState } from 'react'

export type PopoverMenuEntry =
  | { kind: 'item'; label: string; onSelect: () => void; checked?: boolean; danger?: boolean }
  | { kind: 'label'; label: string }
  | { kind: 'separator' }

interface PopoverMenuProps {
  label: string
  x: number
  y: number
  entries: PopoverMenuEntry[]
  onClose: (returnFocus: boolean) => void
  /** Presses on the button that opens this menu are left to that button's own toggle. */
  toggleSelector?: string
}

const EDGE_GAP = 8

// Drawn in-app because native popup menus never appear with this Electron on macOS 27.
export function PopoverMenu({
  label,
  x,
  y,
  entries,
  onClose,
  toggleSelector
}: PopoverMenuProps): React.JSX.Element {
  const menuRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  const [position, setPosition] = useState({ left: x, top: y })

  useEffect(() => {
    onCloseRef.current = onClose
  })

  useLayoutEffect(() => {
    const menu = menuRef.current
    if (!menu) return
    const { width, height } = menu.getBoundingClientRect()
    setPosition({
      left: Math.max(EDGE_GAP, Math.min(x, window.innerWidth - width - EDGE_GAP)),
      top: Math.max(EDGE_GAP, Math.min(y, window.innerHeight - height - EDGE_GAP))
    })
  }, [x, y])

  useEffect(() => {
    menuRef.current?.querySelector<HTMLButtonElement>('[role^="menuitem"]')?.focus()
    const closeOnOutsidePointer = (event: PointerEvent): void => {
      const target = event.target as Element
      if (menuRef.current?.contains(target)) return
      if (toggleSelector && target.closest(toggleSelector)) return
      onCloseRef.current(false)
    }
    const close = (): void => onCloseRef.current(false)
    document.addEventListener('pointerdown', closeOnOutsidePointer)
    window.addEventListener('blur', close)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer)
      window.removeEventListener('blur', close)
      window.removeEventListener('resize', close)
    }
  }, [toggleSelector])

  return (
    <div
      ref={menuRef}
      className="popover-menu"
      role="menu"
      aria-label={label}
      style={position}
      onKeyDown={(event) => {
        if (event.key === 'Escape' || event.key === 'Tab') {
          event.preventDefault()
          onClose(true)
        }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault()
          const items = [
            ...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role^="menuitem"]')
          ]
          const current = items.indexOf(document.activeElement as HTMLButtonElement)
          const step = event.key === 'ArrowDown' ? 1 : -1
          items[(current + step + items.length) % items.length]?.focus()
        }
      }}
    >
      {entries.map((entry, index) => {
        if (entry.kind === 'separator') {
          return <div key={index} role="separator" className="popover-menu-separator" />
        }
        if (entry.kind === 'label') {
          return (
            <div key={index} className="popover-menu-label" role="presentation">
              {entry.label}
            </div>
          )
        }
        return (
          <button
            key={index}
            type="button"
            className={entry.danger ? 'popover-menu-danger' : undefined}
            role={entry.checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
            aria-checked={entry.checked}
            onClick={() => {
              onClose(false)
              entry.onSelect()
            }}
          >
            {entry.label}
          </button>
        )
      })}
    </div>
  )
}
