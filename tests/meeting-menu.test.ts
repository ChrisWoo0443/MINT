import { describe, expect, it } from 'vitest'
import type { MeetingMenuAction } from '../src/shared/api-types'
import type { PopoverMenuEntry } from '../src/renderer/src/components/PopoverMenu'
import { meetingMenuEntries } from '../src/renderer/src/lib/meeting-menu'

type MenuItem = Extract<PopoverMenuEntry, { kind: 'item' }>

function itemNamed(entries: PopoverMenuEntry[], label: string): MenuItem {
  return entries.find((entry): entry is MenuItem => entry.kind === 'item' && entry.label === label)!
}

describe('meetingMenuEntries', () => {
  it('maps choices to actions and marks the current tags and folder', () => {
    const chosen: MeetingMenuAction[] = []
    const entries = meetingMenuEntries(
      {
        meetingId: 'm',
        tags: [{ id: 't1', name: 'Product', selected: true }],
        sections: [{ id: 's1', name: 'Hiring', selected: true }]
      },
      (action) => chosen.push(action)
    )
    itemNamed(entries, 'Product').onSelect()
    itemNamed(entries, 'Hiring').onSelect()
    itemNamed(entries, 'No Folder').onSelect()
    itemNamed(entries, 'Save as PDF…').onSelect()
    itemNamed(entries, 'Delete…').onSelect()
    expect(chosen).toEqual([
      { type: 'toggleTag', tagId: 't1' },
      { type: 'moveToSection', sectionId: 's1' },
      { type: 'moveToSection', sectionId: null },
      { type: 'export', format: 'pdf' },
      { type: 'delete' }
    ])
    expect(itemNamed(entries, 'Product').checked).toBe(true)
    expect(itemNamed(entries, 'Hiring').checked).toBe(true)
    expect(itemNamed(entries, 'No Folder').checked).toBe(false)
    expect(itemNamed(entries, 'Delete…').danger).toBe(true)
  })

  it('skips the tags group when there are no tags and checks No Folder when unfiled', () => {
    const entries = meetingMenuEntries({ meetingId: 'm', tags: [], sections: [] }, () => {})
    const labels = entries.flatMap((entry) => (entry.kind === 'label' ? [entry.label] : []))
    expect(labels).toEqual(['Move to Folder', 'Export'])
    expect(itemNamed(entries, 'No Folder').checked).toBe(true)
  })
})
