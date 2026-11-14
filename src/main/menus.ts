import type { MenuItemConstructorOptions } from 'electron'
import type { MenuCommand } from '../shared/api-types'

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
