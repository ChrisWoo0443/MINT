export interface GroupableMeeting {
  id: string
  startedAt: string
}
export interface CustomSection {
  id: string
  name: string
}
export interface MeetingGroup<M> {
  section: string
  name: string
  meetings: M[]
}

export const DATE_SECTION_ORDER = [
  'Today',
  'Yesterday',
  'This Week',
  'This Month',
  'Older'
] as const

export function getDateSection(dateStr: string, now: Date = new Date()): string {
  const date = new Date(dateStr)

  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const startOfYesterday = new Date(startOfToday.getTime() - 86400000)
  const startOfWeek = new Date(startOfToday)
  startOfWeek.setDate(startOfToday.getDate() - startOfToday.getDay())
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)

  if (date >= startOfToday) return 'Today'
  if (date >= startOfYesterday) return 'Yesterday'
  if (date >= startOfWeek) return 'This Week'
  if (date >= startOfMonth) return 'This Month'
  return 'Older'
}

const isDateSection = (value: string | undefined): value is string =>
  value !== undefined && (DATE_SECTION_ORDER as readonly string[]).includes(value)

export function groupMeetings<M extends GroupableMeeting>(
  meetings: M[],
  options: {
    customSections: CustomSection[]
    sectionAssignments: Record<string, string>
    sectionNames: Record<string, string>
    filterSectionId: string | null
    now?: Date
  }
): MeetingGroup<M>[] {
  const { sectionAssignments, sectionNames, filterSectionId, now } = options
  const bySection = new Map<string, M[]>()
  for (const meeting of meetings) {
    const assigned = sectionAssignments[meeting.id]
    let section: string
    if (filterSectionId !== null) {
      if (assigned !== filterSectionId) continue
      section = getDateSection(meeting.startedAt, now)
    } else {
      section = isDateSection(assigned) ? assigned : getDateSection(meeting.startedAt, now)
    }
    const bucket = bySection.get(section)
    if (bucket) bucket.push(meeting)
    else bySection.set(section, [meeting])
  }
  return DATE_SECTION_ORDER.filter((section) => bySection.has(section)).map((section) => ({
    section,
    name: sectionNames[section] ?? section,
    meetings: bySection.get(section)!
  }))
}

export function sectionOf(
  meetingId: string,
  sectionAssignments: Record<string, string>,
  customSections: CustomSection[]
): string | null {
  const assigned = sectionAssignments[meetingId]
  return customSections.some((section) => section.id === assigned) ? assigned : null
}

export function canDropOnDateGroup(
  meetingId: string,
  sectionAssignments: Record<string, string>,
  customSections: CustomSection[]
): boolean {
  return sectionOf(meetingId, sectionAssignments, customSections) === null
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

export function visibleMeetingIds<M extends GroupableMeeting>(
  groups: MeetingGroup<M>[],
  collapsed: Record<string, boolean>
): string[] {
  return groups
    .filter((group) => !collapsed[group.section])
    .flatMap((group) => group.meetings.map((m) => m.id))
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
