import { describe, expect, it } from 'vitest'
import {
  isEditableTarget,
  listKeyAction,
  meetingMenuArgs,
  shouldStartRename,
  type ListKeyAction
} from '../src/renderer/src/lib/shortcuts'

const key = (
  k: string,
  extra: Partial<{
    metaKey: boolean
    ctrlKey: boolean
    altKey: boolean
    targetIsEditable: boolean
    targetInDetailPane: boolean
    defaultPrevented: boolean
  }> = {}
): ListKeyAction =>
  listKeyAction({
    key: k,
    metaKey: false,
    ctrlKey: false,
    altKey: false,
    targetIsEditable: false,
    ...extra
  })

describe('shortcuts', () => {
  it('maps arrows, delete and escape', () => {
    expect(key('ArrowDown')).toBe('next')
    expect(key('ArrowUp')).toBe('previous')
    expect(key('Backspace')).toBe('delete')
    expect(key('Delete')).toBe('delete')
    expect(key('Escape')).toBe('escape')
    expect(key('a')).toBeNull()
  })
  it('ignores list keys while typing in a field', () => {
    for (const k of ['ArrowDown', 'ArrowUp', 'Backspace', 'Delete', 'Escape']) {
      expect(key(k, { targetIsEditable: true })).toBeNull()
    }
  })
  it('ignores list keys with a command modifier', () => {
    expect(key('Backspace', { metaKey: true })).toBeNull()
    expect(key('ArrowDown', { altKey: true })).toBeNull()
    expect(key('Escape', { metaKey: true })).toBe('escape')
  })
  it('leaves arrows and delete to the detail pane when focus is inside it', () => {
    for (const k of ['ArrowDown', 'ArrowUp', 'Backspace', 'Delete']) {
      expect(key(k, { targetInDetailPane: true })).toBeNull()
    }
    expect(key('Escape', { targetInDetailPane: true })).toBe('escape')
  })
  it('ignores keys another handler already consumed', () => {
    for (const k of ['ArrowDown', 'Backspace', 'Escape']) {
      expect(key(k, { defaultPrevented: true })).toBeNull()
    }
  })
  it('builds context menu args with selection state', () => {
    expect(
      meetingMenuArgs(
        'm1',
        ['t1'],
        [
          { id: 't1', name: 'Product' },
          { id: 't2', name: 'Design' }
        ],
        [{ id: 's1', name: 'Hiring' }],
        { m1: 's1' }
      )
    ).toEqual({
      meetingId: 'm1',
      tags: [
        { id: 't1', name: 'Product', selected: true },
        { id: 't2', name: 'Design', selected: false }
      ],
      sections: [{ id: 's1', name: 'Hiring', selected: true }]
    })
  })
  it('isEditableTarget covers note line inputs', () => {
    const noteLineInput = { tagName: 'TEXTAREA', isContentEditable: false } as unknown as EventTarget
    expect(isEditableTarget(noteLineInput)).toBe(true)
    expect(
      isEditableTarget({ tagName: 'DIV', isContentEditable: false } as unknown as EventTarget)
    ).toBe(false)
    expect(isEditableTarget(null)).toBe(false)
  })
  it('starts a rename only for the requested meeting, once', () => {
    expect(shouldStartRename(null, 'm1', 0)).toBe(false)
    expect(shouldStartRename({ meetingId: 'm2', nonce: 1 }, 'm1', 0)).toBe(false)
    expect(shouldStartRename({ meetingId: 'm1', nonce: 1 }, 'm1', 0)).toBe(true)
    expect(shouldStartRename({ meetingId: 'm1', nonce: 1 }, 'm1', 1)).toBe(false)
    expect(shouldStartRename({ meetingId: 'm1', nonce: 2 }, 'm1', 1)).toBe(true)
  })
})
