import type { MenuItemConstructorOptions } from 'electron'
import type {
  ChatMenuAction,
  MenuChoiceItem,
  MenuCommand,
  MeetingMenuAction,
  MeetingMenuArgs
} from '../shared/api-types'

export function appMenuTemplate(
  send: (command: MenuCommand) => void,
  isDev: boolean
): MenuItemConstructorOptions[] {
  const item = (
    label: string,
    accelerator: string,
    command: MenuCommand
  ): MenuItemConstructorOptions => ({ label, accelerator, click: () => send(command) })

  return [
    { role: 'appMenu' },
    {
      label: 'File',
      submenu: [
        item('Start/Stop Recording', 'CmdOrCtrl+R', 'toggle-recording'),
        item('Find', 'CmdOrCtrl+F', 'find'),
        { type: 'separator' },
        item('Meetings', 'CmdOrCtrl+1', 'view-meetings'),
        item('Ask', 'CmdOrCtrl+2', 'view-ask'),
        item('Settings', 'CmdOrCtrl+3', 'view-settings')
      ]
    },
    { role: 'editMenu' },
    // Not role 'viewMenu': its Reload would take Cmd+R from recording.
    {
      label: 'View',
      submenu: [
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' }
      ]
    },
    { role: 'windowMenu' },
    ...(isDev
      ? [
          {
            label: 'Developer',
            submenu: [{ role: 'toggleDevTools' }]
          } as MenuItemConstructorOptions
        ]
      : [])
  ]
}

function checkboxes(
  items: MenuChoiceItem[],
  emptyLabel: string,
  onClick: (id: string) => void
): MenuItemConstructorOptions[] {
  if (items.length === 0) return [{ label: emptyLabel, enabled: false }]
  return items.map((entry) => ({
    label: entry.name,
    type: 'checkbox',
    checked: entry.selected,
    click: () => onClick(entry.id)
  }))
}

export function meetingMenuTemplate(
  args: MeetingMenuArgs,
  choose: (action: MeetingMenuAction) => void
): MenuItemConstructorOptions[] {
  const sectionItems = args.sections.length
    ? [
        ...checkboxes(args.sections, '', (sectionId) =>
          choose({ type: 'moveToSection', sectionId })
        ),
        { type: 'separator' } as MenuItemConstructorOptions,
        { label: 'No Folder', click: () => choose({ type: 'moveToSection', sectionId: null }) }
      ]
    : [
        { label: 'No Folders', enabled: false },
        { type: 'separator' } as MenuItemConstructorOptions,
        { label: 'No Folder', click: () => choose({ type: 'moveToSection', sectionId: null }) }
      ]

  return [
    { label: 'Open', click: () => choose({ type: 'open' }) },
    { label: 'Rename', click: () => choose({ type: 'rename' }) },
    {
      label: 'Tags',
      submenu: checkboxes(args.tags, 'No Tags', (tagId) => choose({ type: 'toggleTag', tagId }))
    },
    { label: 'Move to Folder', submenu: sectionItems },
    {
      label: 'Export',
      submenu: [
        {
          label: 'Copy to Clipboard',
          click: () => choose({ type: 'export', format: 'clipboard' })
        },
        { label: 'Save as Markdown…', click: () => choose({ type: 'export', format: 'markdown' }) },
        { label: 'Save as PDF…', click: () => choose({ type: 'export', format: 'pdf' }) }
      ]
    },
    { type: 'separator' },
    { label: 'Delete…', click: () => choose({ type: 'delete' }) }
  ]
}

export function chatMenuTemplate(
  choose: (action: ChatMenuAction) => void
): MenuItemConstructorOptions[] {
  return [
    { label: 'Rename', click: () => choose('rename') },
    { type: 'separator' },
    { label: 'Delete Chat…', click: () => choose('delete') }
  ]
}

export function popupForChoice<T>(
  popup: (template: MenuItemConstructorOptions[], onClosed: () => void) => void,
  build: (choose: (choice: T) => void) => MenuItemConstructorOptions[]
): Promise<T | null> {
  return new Promise((resolve) => {
    // Promise ignores later resolves, so the first choice wins. macOS can fire the close
    // callback before the clicked item's click handler, so null is deferred a macrotask.
    popup(build(resolve), () => {
      setTimeout(() => resolve(null), 0)
    })
  })
}
