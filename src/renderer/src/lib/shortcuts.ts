import type { MeetingMenuArgs } from '../../../shared/api-types'

export type ListKeyAction = 'next' | 'previous' | 'delete' | 'escape' | null

export function listKeyAction(event: {
  key: string
  metaKey: boolean
  ctrlKey: boolean
  altKey: boolean
  targetIsEditable: boolean
  targetInDetailPane?: boolean
  defaultPrevented?: boolean
}): ListKeyAction {
  if (event.targetIsEditable || event.defaultPrevented) return null
  if (event.key === 'Escape') return 'escape'
  // Arrows scroll the detail pane, and its own toolbar has Delete.
  if (event.metaKey || event.ctrlKey || event.altKey || event.targetInDetailPane) return null
  if (event.key === 'ArrowDown') return 'next'
  if (event.key === 'ArrowUp') return 'previous'
  if (event.key === 'Backspace' || event.key === 'Delete') return 'delete'
  return null
}

export function isEditableTarget(target: EventTarget | null): boolean {
  // Duck-typed so it works outside the DOM (tests) as well as on real elements.
  if (target === null || !('tagName' in target)) return false
  const element = target as HTMLElement
  return (
    element.isContentEditable ||
    element.tagName === 'INPUT' ||
    element.tagName === 'TEXTAREA' ||
    element.tagName === 'SELECT'
  )
}

export function isInDetailPane(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('.detail-pane, .live-recording-host') !== null
}

export function meetingMenuArgs(
  meetingId: string,
  meetingTags: string[],
  tags: { id: string; name: string }[],
  customSections: { id: string; name: string }[],
  sectionAssignments: Record<string, string>
): MeetingMenuArgs {
  return {
    meetingId,
    tags: tags.map(({ id, name }) => ({ id, name, selected: meetingTags.includes(id) })),
    sections: customSections.map(({ id, name }) => ({
      id,
      name,
      selected: sectionAssignments[meetingId] === id
    }))
  }
}

export interface RenameRequest {
  meetingId: string
  nonce: number
}

export function shouldStartRename(
  request: RenameRequest | null,
  meetingId: string,
  handledNonce: number
): boolean {
  return request !== null && request.meetingId === meetingId && request.nonce !== handledNonce
}
