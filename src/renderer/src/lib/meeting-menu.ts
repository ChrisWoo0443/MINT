import type { MeetingMenuAction, MeetingMenuArgs } from '../../../shared/api-types'
import type { PopoverMenuEntry } from '../components/PopoverMenu'

export function meetingMenuEntries(
  args: MeetingMenuArgs,
  choose: (action: MeetingMenuAction) => void
): PopoverMenuEntry[] {
  const item = (
    label: string,
    action: MeetingMenuAction,
    extra: { checked?: boolean; danger?: boolean } = {}
  ): PopoverMenuEntry => ({ kind: 'item', label, onSelect: () => choose(action), ...extra })
  const separator: PopoverMenuEntry = { kind: 'separator' }

  return [
    item('Open', { type: 'open' }),
    item('Rename', { type: 'rename' }),
    ...(args.tags.length > 0
      ? [
          separator,
          { kind: 'label', label: 'Tags' } as const,
          ...args.tags.map((tag) =>
            item(tag.name, { type: 'toggleTag', tagId: tag.id }, { checked: tag.selected })
          )
        ]
      : []),
    separator,
    { kind: 'label', label: 'Move to Folder' },
    ...args.sections.map((section) =>
      item(
        section.name,
        { type: 'moveToSection', sectionId: section.id },
        { checked: section.selected }
      )
    ),
    item(
      'No Folder',
      { type: 'moveToSection', sectionId: null },
      { checked: !args.sections.some((section) => section.selected) }
    ),
    separator,
    { kind: 'label', label: 'Export' },
    item('Copy to Clipboard', { type: 'export', format: 'clipboard' }),
    item('Save as Markdown…', { type: 'export', format: 'markdown' }),
    item('Save as PDF…', { type: 'export', format: 'pdf' }),
    separator,
    item('Delete…', { type: 'delete' }, { danger: true })
  ]
}
