import { describe, expect, it } from 'vitest'
import { clampPaneWidth, PANE_LIMITS } from '../src/renderer/src/lib/pane-width'

describe('clampPaneWidth', () => {
  it('keeps widths inside the pane limits', () => {
    expect(clampPaneWidth(100, PANE_LIMITS.sidebar)).toBe(160)
    expect(clampPaneWidth(999, PANE_LIMITS.sidebar)).toBe(280)
    expect(clampPaneWidth(300.6, PANE_LIMITS.list)).toBe(301)
  })

  it('falls back to the default for missing or garbage stored values', () => {
    expect(clampPaneWidth(Number.NaN, PANE_LIMITS.list)).toBe(260)
    expect(clampPaneWidth(Number('wide'), PANE_LIMITS.sidebar)).toBe(180)
  })
})
