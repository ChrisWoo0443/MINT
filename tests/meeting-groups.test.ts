import { describe, it, expect } from 'vitest'
import {
  groupMeetings,
  sectionOf,
  canDropOnDateGroup,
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

  it('shows a sectioned meeting under its real date in the unfiltered view', () => {
    const groups = groupMeetings(meetings, {
      customSections,
      sectionAssignments: { a: 'section-1' },
      sectionNames: {},
      filterSectionId: null,
      now
    })
    expect(groups.map((g) => [g.section, g.meetings.map((m) => m.id)])).toEqual([
      ['Today', ['a', 'b']],
      ['Older', ['c']]
    ])
  })
  it('keeps a date override', () => {
    const groups = groupMeetings(meetings, {
      customSections,
      sectionAssignments: { c: 'Yesterday' },
      sectionNames: { Yesterday: 'Recent' },
      filterSectionId: null,
      now
    })
    expect(groups.find((g) => g.section === 'Yesterday')).toEqual({
      section: 'Yesterday',
      name: 'Recent',
      meetings: [meetings[2]]
    })
  })
  it('filters to one section, still grouped by date', () => {
    const groups = groupMeetings(meetings, {
      customSections,
      sectionAssignments: { a: 'section-1', c: 'section-1' },
      sectionNames: {},
      filterSectionId: 'section-1',
      now
    })
    expect(groups.map((g) => [g.section, g.meetings.map((m) => m.id)])).toEqual([
      ['Today', ['a']],
      ['Older', ['c']]
    ])
  })
  it('treats a stale section id as no section', () => {
    expect(sectionOf('a', { a: 'section-gone' }, customSections)).toBeNull()
    expect(canDropOnDateGroup('a', { a: 'section-gone' }, customSections)).toBe(true)
    expect(canDropOnDateGroup('a', { a: 'section-1' }, customSections)).toBe(false)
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
  it('lists visible ids and skips collapsed groups', () => {
    const groups = groupMeetings(meetings, {
      customSections,
      sectionAssignments: {},
      sectionNames: {},
      filterSectionId: null,
      now
    })
    expect(visibleMeetingIds(groups, { Today: true })).toEqual(['c'])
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
