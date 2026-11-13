import { describe, it, expect } from 'vitest'
import {
  groupMeetings,
  sectionOf,
  meetingWhen,
  formatMeetingLength,
  assignSection,
  removeSectionAssignments,
  resolveSectionFilter,
  visibleMeetingIds,
  adjacentMeetingId,
  nextSelectionAfterDelete,
  selectionAfterDelete
} from '../src/renderer/src/lib/meeting-groups'

describe('meeting-groups', () => {
  const now = new Date(2026, 10, 10, 15, 0)
  const today = new Date(2026, 10, 10, 9).toISOString()
  const lastMonth = new Date(2026, 9, 2, 9).toISOString()
  const meetings = [
    { id: 'a', startedAt: today },
    { id: 'b', startedAt: today },
    { id: 'c', startedAt: lastMonth }
  ]
  const customSections = [{ id: 'section-1', name: 'Hiring' }]

  const groupKeys = (
    groups: { key: string; label: string; meetings: { id: string }[] }[]
  ): [string, string[]][] => groups.map((g) => [g.label, g.meetings.map((m) => m.id)])

  it('shows a sectioned meeting under its real date in the unfiltered view', () => {
    const groups = groupMeetings(meetings, {
      sectionAssignments: { a: 'section-1' },
      filterSectionId: null,
      now
    })
    expect(groupKeys(groups)).toEqual([
      ['Today', ['a', 'b']],
      ['October', ['c']]
    ])
  })
  it('groups by Today, Yesterday, Previous 7 days, then month, newest first', () => {
    const at = (y: number, m: number, d: number, h = 9): string =>
      new Date(y, m, d, h).toISOString()
    const spread = [
      { id: 'sep-last-year', startedAt: at(2025, 8, 20) },
      { id: 'early-nov', startedAt: at(2026, 10, 2) },
      { id: 'today-late', startedAt: at(2026, 10, 10, 14) },
      { id: 'yesterday', startedAt: at(2026, 10, 9) },
      { id: 'week', startedAt: at(2026, 10, 4) },
      { id: 'today-early', startedAt: at(2026, 10, 10, 8) },
      { id: 'oct', startedAt: at(2026, 9, 15) }
    ]
    const groups = groupMeetings(spread, { sectionAssignments: {}, filterSectionId: null, now })
    expect(groupKeys(groups)).toEqual([
      ['Today', ['today-late', 'today-early']],
      ['Yesterday', ['yesterday']],
      ['Previous 7 days', ['week']],
      ['November', ['early-nov']],
      ['October', ['oct']],
      ['September 2025', ['sep-last-year']]
    ])
  })
  it('ignores old date-heading overrides from the previous list', () => {
    const groups = groupMeetings(meetings, {
      sectionAssignments: { c: 'Yesterday' },
      filterSectionId: null,
      now
    })
    expect(groupKeys(groups)).toEqual([
      ['Today', ['a', 'b']],
      ['October', ['c']]
    ])
  })
  it('filters to one section, still grouped by date', () => {
    const groups = groupMeetings(meetings, {
      sectionAssignments: { a: 'section-1', c: 'section-1' },
      filterSectionId: 'section-1',
      now
    })
    expect(groupKeys(groups)).toEqual([
      ['Today', ['a']],
      ['October', ['c']]
    ])
  })
  it('treats a stale section id as no section', () => {
    expect(sectionOf('a', { a: 'section-gone' }, customSections)).toBeNull()
    expect(sectionOf('a', { a: 'section-1' }, customSections)).toBe('section-1')
  })
  it('assigning a section replaces a date override and null clears it', () => {
    const before = { a: 'Yesterday' }
    expect(assignSection(before, 'a', 'section-1')).toEqual({ a: 'section-1' })
    expect(assignSection({ a: 'section-1' }, 'a', null)).toEqual({})
    expect(before).toEqual({ a: 'Yesterday' })
  })
  it('removes every assignment to a deleted section', () => {
    expect(
      removeSectionAssignments({ a: 'section-1', b: 'Today', c: 'section-1' }, 'section-1')
    ).toEqual({ b: 'Today' })
  })
  it('falls back to all meetings when the filtered section no longer exists', () => {
    expect(resolveSectionFilter('section-gone', customSections)).toBeNull()
    expect(resolveSectionFilter('section-1', customSections)).toBe('section-1')
  })
  it('lists visible ids in display order', () => {
    const groups = groupMeetings(meetings, { sectionAssignments: {}, filterSectionId: null, now })
    expect(visibleMeetingIds(groups)).toEqual(['a', 'b', 'c'])
  })
  it('describes when a meeting happened without repeating its heading', () => {
    const tuesdayAfternoon = new Date(2026, 10, 10, 14, 30).toISOString()
    const time = new Date(tuesdayAfternoon).toLocaleTimeString(undefined, {
      hour: 'numeric',
      minute: '2-digit'
    })
    expect(meetingWhen(tuesdayAfternoon, 'today', now)).toBe(time)
    expect(meetingWhen(tuesdayAfternoon, 'yesterday', now)).toBe(time)
    expect(meetingWhen(tuesdayAfternoon, 'week', now)).toBe(
      new Date(tuesdayAfternoon).toLocaleDateString(undefined, { weekday: 'long' })
    )
    expect(meetingWhen(tuesdayAfternoon, 'month-2026-10', now)).toBe(
      new Date(tuesdayAfternoon).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
    )
    const lastYear = new Date(2025, 8, 20).toISOString()
    expect(meetingWhen(lastYear, 'search', now)).toContain('2025')
  })
  it('formats meeting length in words', () => {
    const start = '2026-11-10T09:00:00.000Z'
    expect(formatMeetingLength(start, '2026-11-10T09:00:40.000Z')).toBe('40 sec')
    expect(formatMeetingLength(start, '2026-11-10T09:24:10.000Z')).toBe('24 min')
    expect(formatMeetingLength(start, '2026-11-10T10:05:00.000Z')).toBe('1 hr 5 min')
    expect(formatMeetingLength(start, '2026-11-10T11:00:00.000Z')).toBe('2 hr')
  })
  it('moves through ids and clamps at the ends', () => {
    expect(adjacentMeetingId(['a', 'b', 'c'], 'b', 1)).toBe('c')
    expect(adjacentMeetingId(['a', 'b', 'c'], 'c', 1)).toBe('c')
    expect(adjacentMeetingId(['a', 'b', 'c'], null, -1)).toBe('c')
    expect(adjacentMeetingId([], null, 1)).toBeNull()
  })
  it('selects a neighbor after a delete', () => {
    expect(nextSelectionAfterDelete(['a', 'b', 'c'], 'b')).toBe('c')
    expect(nextSelectionAfterDelete(['a', 'b', 'c'], 'c')).toBe('b')
    expect(nextSelectionAfterDelete(['a'], 'a')).toBeNull()
  })
  it('moves the selection only when the selected meeting is deleted', () => {
    expect(selectionAfterDelete('b', 'b', ['a', 'b', 'c'])).toBe('c')
    expect(selectionAfterDelete('a', 'b', ['a', 'b', 'c'])).toBe('a')
    expect(selectionAfterDelete('x', 'b', ['a', 'b', 'c'])).toBe('x')
    expect(selectionAfterDelete(null, 'b', ['a', 'b', 'c'])).toBeNull()
    expect(selectionAfterDelete('x', 'x', ['a', 'b'])).toBeNull()
  })
})
