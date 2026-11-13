import { useState } from 'react'

export interface PaneLimits {
  min: number
  max: number
  fallback: number
}

// The window's 960px minimum still leaves the detail pane 260px at both maximums.
export const PANE_LIMITS = {
  sidebar: { min: 160, max: 280, fallback: 180 },
  list: { min: 220, max: 420, fallback: 260 }
} satisfies Record<string, PaneLimits>

export function clampPaneWidth(width: number, limits: PaneLimits): number {
  if (!Number.isFinite(width)) return limits.fallback
  return Math.round(Math.min(limits.max, Math.max(limits.min, width)))
}

export function usePaneWidth(
  storageKey: string,
  limits: PaneLimits
): [number, (width: number) => void] {
  const [width, setWidth] = useState(() => {
    const stored = localStorage.getItem(storageKey)
    return stored === null ? limits.fallback : clampPaneWidth(Number(stored), limits)
  })
  const resize = (next: number): void => {
    const clamped = clampPaneWidth(next, limits)
    setWidth(clamped)
    localStorage.setItem(storageKey, String(clamped))
  }
  return [width, resize]
}
