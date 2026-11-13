import { useRef } from 'react'
import type { PaneLimits } from '../lib/pane-width'

interface PaneResizerProps {
  label: string
  width: number
  limits: PaneLimits
  onResize: (width: number) => void
  className: string
}

export function PaneResizer({
  label,
  width,
  limits,
  onResize,
  className
}: PaneResizerProps): React.JSX.Element {
  const drag = useRef<{ startX: number; startWidth: number } | null>(null)

  const endDrag = (): void => {
    drag.current = null
    document.documentElement.classList.remove('resizing-panes')
  }

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={width}
      aria-valuemin={limits.min}
      aria-valuemax={limits.max}
      tabIndex={0}
      title="Drag to resize, double-click to reset"
      className={`pane-resizer ${className}`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = { startX: e.clientX, startWidth: width }
        document.documentElement.classList.add('resizing-panes')
      }}
      onPointerMove={(e) => {
        if (drag.current) onResize(drag.current.startWidth + e.clientX - drag.current.startX)
      }}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onDoubleClick={() => onResize(limits.fallback)}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 40 : 10
        const next = {
          ArrowLeft: width - step,
          ArrowRight: width + step,
          Home: limits.min,
          End: limits.max
        }[e.key]
        if (next === undefined) return
        e.preventDefault()
        onResize(next)
      }}
    />
  )
}
