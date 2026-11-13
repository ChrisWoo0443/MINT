export interface GroupableMeeting {
  id: string
  startedAt: string
}
export interface CustomSection {
  id: string
  name: string
}
export interface MeetingGroup<M> {
  key: string
  label: string
  meetings: M[]
}

const DAY_MS = 86400000

// 'today' | 'yesterday' | 'week' | 'month-YYYY-MM'
export function dateGroupOf(
  dateStr: string,
  now: Date = new Date()
): { key: string; label: string } {
  const date = new Date(dateStr)
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const time = date.getTime()
  if (time >= startOfToday) return { key: 'today', label: 'Today' }
  if (time >= startOfToday - DAY_MS) return { key: 'yesterday', label: 'Yesterday' }
  if (time >= startOfToday - 7 * DAY_MS) {
    return { key: 'week', label: 'Previous 7 days' }
  }
  const month = date.toLocaleDateString(undefined, {
    month: 'long',
    ...(date.getFullYear() !== now.getFullYear() && { year: 'numeric' })
  })
  const monthNumber = String(date.getMonth() + 1).padStart(2, '0')
  return { key: `month-${date.getFullYear()}-${monthNumber}`, label: month }
}

export function groupMeetings<M extends GroupableMeeting>(
  meetings: M[],
  options: {
    sectionAssignments: Record<string, string>
    filterSectionId: string | null
    now?: Date
  }
): MeetingGroup<M>[] {
  const { sectionAssignments, filterSectionId, now } = options
  const newestFirst = meetings
    .filter(
      (meeting) => filterSectionId === null || sectionAssignments[meeting.id] === filterSectionId
    )
    .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())
  const groups: MeetingGroup<M>[] = []
  for (const meeting of newestFirst) {
    const group = dateGroupOf(meeting.startedAt, now)
    const last = groups[groups.length - 1]
    if (last?.key === group.key) last.meetings.push(meeting)
    else groups.push({ key: group.key, label: group.label, meetings: [meeting] })
  }
  return groups
}

// The heading already says the day, so rows only add what it leaves out.
export function meetingWhen(startedAt: string, groupKey: string, now: Date = new Date()): string {
  const date = new Date(startedAt)
  if (groupKey === 'today' || groupKey === 'yesterday') {
    return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
  }
  if (groupKey === 'week') return date.toLocaleDateString(undefined, { weekday: 'long' })
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(date.getFullYear() !== now.getFullYear() && { year: 'numeric' })
  })
}

export function formatMeetingLength(startedAt: string, endedAt: string): string {
  const seconds = Math.max(0, Math.round((Date.parse(endedAt) - Date.parse(startedAt)) / 1000))
  if (seconds < 60) return `${seconds} sec`
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  return minutes % 60 ? `${hours} hr ${minutes % 60} min` : `${hours} hr`
}

export function sectionOf(
  meetingId: string,
  sectionAssignments: Record<string, string>,
  customSections: CustomSection[]
): string | null {
  const assigned = sectionAssignments[meetingId]
  return customSections.some((section) => section.id === assigned) ? assigned : null
}

export function assignSection(
  sectionAssignments: Record<string, string>,
  meetingId: string,
  target: string | null
): Record<string, string> {
  const next = { ...sectionAssignments }
  if (target === null) delete next[meetingId]
  else next[meetingId] = target
  return next
}

export function removeSectionAssignments(
  sectionAssignments: Record<string, string>,
  sectionId: string
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(sectionAssignments).filter(([, value]) => value !== sectionId)
  )
}

export function resolveSectionFilter(
  filterSectionId: string | null,
  customSections: CustomSection[]
): string | null {
  return customSections.some((section) => section.id === filterSectionId) ? filterSectionId : null
}

export function visibleMeetingIds<M extends GroupableMeeting>(groups: MeetingGroup<M>[]): string[] {
  return groups.flatMap((group) => group.meetings.map((m) => m.id))
}

export function adjacentMeetingId(
  orderedIds: string[],
  currentId: string | null,
  direction: 1 | -1
): string | null {
  if (orderedIds.length === 0) return null
  const index = currentId === null ? -1 : orderedIds.indexOf(currentId)
  if (index === -1) return direction === 1 ? orderedIds[0] : orderedIds[orderedIds.length - 1]
  return orderedIds[Math.min(orderedIds.length - 1, Math.max(0, index + direction))]
}

export function nextSelectionAfterDelete(orderedIds: string[], deletedId: string): string | null {
  const index = orderedIds.indexOf(deletedId)
  if (index === -1) return null
  return orderedIds[index + 1] ?? orderedIds[index - 1] ?? null
}

export function selectionAfterDelete(
  selectedId: string | null,
  deletedId: string,
  visibleIds: string[]
): string | null {
  return selectedId === deletedId ? nextSelectionAfterDelete(visibleIds, deletedId) : selectedId
}
