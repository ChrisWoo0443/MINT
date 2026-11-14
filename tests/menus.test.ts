import { describe, it, expect } from 'vitest'
import type { MenuItemConstructorOptions } from 'electron'
import {
  appMenuTemplate,
  chatMenuTemplate,
  meetingMenuTemplate,
  popupForChoice
} from '../src/main/menus'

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

  it('chat menu offers Rename and Delete', () => {
    const chosen: string[] = []
    const template = chatMenuTemplate((action) => chosen.push(action))
    const labels = template.filter((item) => item.label).map((item) => item.label)
    expect(labels).toEqual(['Rename', 'Delete Chat…'])
    for (const item of template) (item.click as (() => void) | undefined)?.()
    expect(chosen).toEqual(['rename', 'delete'])
  })

  it('meeting menu maps clicks to actions', () => {
    const chosen: unknown[] = []
    const template = meetingMenuTemplate(
      {
        meetingId: 'm',
        tags: [{ id: 't1', name: 'Product', selected: true }],
        sections: [{ id: 's1', name: 'Hiring', selected: false }]
      },
      (a) => chosen.push(a)
    )
    const find = (label: string, list = template): MenuItemConstructorOptions =>
      list.find((i) => i.label === label)!
    ;(find('Product', find('Tags').submenu as MenuItemConstructorOptions[]).click as () => void)()
    ;(
      find('No Folder', find('Move to Folder').submenu as MenuItemConstructorOptions[])
        .click as () => void
    )()
    ;(find('Delete…').click as () => void)()
    expect(chosen).toEqual([
      { type: 'toggleTag', tagId: 't1' },
      { type: 'moveToSection', sectionId: null },
      { type: 'delete' }
    ])
    expect(find('Product', find('Tags').submenu as MenuItemConstructorOptions[]).checked).toBe(true)
  })

  it('resolves null when the menu closes without a choice', async () => {
    const result = popupForChoice<string>(
      (_t, onClosed) => onClosed(),
      () => []
    )
    await expect(result).resolves.toBeNull()
  })

  it('resolves a choice clicked right after close', async () => {
    const result = popupForChoice<string>(
      (template, onClosed) => {
        onClosed()
        ;(template[0].click as () => void)()
      },
      (choose) => [{ label: 'x', click: () => choose('x') }]
    )
    await expect(result).resolves.toBe('x')
  })

  it('resolves the choice made before close', async () => {
    const result = popupForChoice<string>(
      (template, onClosed) => {
        ;(template[0].click as () => void)()
        onClosed()
      },
      (choose) => [{ label: 'x', click: () => choose('x') }]
    )
    await expect(result).resolves.toBe('x')
  })
})
