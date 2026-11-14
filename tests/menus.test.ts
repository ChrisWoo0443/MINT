import { describe, it, expect } from 'vitest'
import type { MenuItemConstructorOptions } from 'electron'
import { appMenuTemplate } from '../src/main/menus'

describe('menus', () => {
  it('app menu keeps the edit menu and never claims Cmd+R for reload', () => {
    const template = appMenuTemplate(() => {}, false)
    const roles = JSON.stringify(template)
    expect(roles).toContain('"role":"editMenu"')
    expect(roles).not.toMatch(/"role":"(viewMenu|reload|forceReload)"/)
  })

  it('app menu keeps zoom and full screen in a View menu', () => {
    const template = appMenuTemplate(() => {}, false)
    const viewMenu = template.find((menu) => menu.label === 'View')
    const viewRoles = ((viewMenu?.submenu as MenuItemConstructorOptions[]) ?? []).map(
      (entry) => entry.role
    )
    expect(viewRoles).toEqual(
      expect.arrayContaining(['resetZoom', 'zoomIn', 'zoomOut', 'togglefullscreen'])
    )
  })

  it('app menu items send their commands', () => {
    const sent: string[] = []
    const items = appMenuTemplate((c) => sent.push(c), false).flatMap(
      (m) => (m.submenu as MenuItemConstructorOptions[] | undefined) ?? []
    )
    const byAccel = (a: string): MenuItemConstructorOptions =>
      items.find((i) => i.accelerator === a)!
    for (const [accel, cmd] of [
      ['CmdOrCtrl+R', 'toggle-recording'],
      ['CmdOrCtrl+F', 'find'],
      ['CmdOrCtrl+1', 'view-meetings'],
      ['CmdOrCtrl+2', 'view-ask'],
      ['CmdOrCtrl+3', 'view-settings']
    ]) {
      ;(byAccel(accel).click as () => void)()
      expect(sent.at(-1)).toBe(cmd)
    }
  })
})
