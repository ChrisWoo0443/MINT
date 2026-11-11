import type { MeetingMenuArgs } from '../../../shared/api-types'

export type ListKeyAction = 'next' | 'previous' | 'delete' | 'escape' | null

export function listKeyAction(event: {
  key: string
  metaKey: boolean
  ctrlKey: boolean
  altKey: boolean
  targetIsEditable: boolean
}): ListKeyAction {
  if (event.targetIsEditable) return null
  if (event.key === 'Escape') return 'escape'
  if (event.metaKey || event.ctrlKey || event.altKey) return null
  if (event.key === 'ArrowDown') return 'next'
  if (event.key === 'ArrowUp') return 'previous'
  if (event.key === 'Backspace' || event.key === 'Delete') return 'delete'
  return null
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return (
    target.isContentEditable ||
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT'
  )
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
