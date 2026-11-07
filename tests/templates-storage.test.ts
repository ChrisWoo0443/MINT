import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mkdir, writeFile, rm, mkdtemp, readdir, readFile } from 'fs/promises'
import { join } from 'path'
import * as os from 'os'

vi.mock('electron', () => ({
  app: { getPath: () => '/tmp/mint-test' }
}))

import { LocalStorageService } from '../src/main/services/local-storage'

let testDir: string
let service: LocalStorageService

beforeEach(async () => {
  testDir = await mkdtemp(join(os.tmpdir(), 'mint-templates-test-'))
  service = new LocalStorageService(testDir)
})

afterEach(async () => {
  await rm(testDir, { recursive: true, force: true })
})

describe('user templates storage', () => {
  it('returns [] when templates.json missing', async () => {
    expect(await service.getUserTemplates()).toEqual([])
  })

  it('saves and reads user templates', async () => {
    const templates = [
      {
        id: 'mine',
        name: 'Mine',
        instructions: 'Be brief',
        sections: [{ title: 'Notes', format: 'bullets' as const, description: 'Key points' }]
      }
    ]
    await service.saveUserTemplates(templates)
    expect(await service.getUserTemplates()).toEqual(templates)
  })
})

describe('notes markdown storage', () => {
  async function createMeeting(id: string): Promise<void> {
    await mkdir(join(testDir, id), { recursive: true })
    await writeFile(
      join(testDir, id, 'metadata.json'),
      JSON.stringify({
        id,
        title: 'Weekly',
        status: 'completed',
        startedAt: '2026-05-03T10:00:00Z',
        endedAt: null
      }),
      'utf-8'
    )
  }

  it('saveNotesMarkdown then getNote returns parsed sections', async () => {
    await createMeeting('m1')
    await service.saveNotesMarkdown('m1', '## Summary\nHello\n\n## Next\n- [ ] Do it')
    expect(await service.getRawNotes('m1')).toBe(
      '# Notes — Weekly\n\n## Summary\nHello\n\n## Next\n- [ ] Do it\n'
    )
    expect((await service.getNote('m1'))?.sections).toEqual([
      { title: 'Summary', format: 'paragraph', items: ['Hello'] },
      { title: 'Next', format: 'tasks', items: ['Do it'] }
    ])
  })

  it('getRawNotes and getMyNotes return empty string when missing', async () => {
    await createMeeting('m2')
    expect(await service.getRawNotes('m2')).toBe('')
    expect(await service.getMyNotes('m2')).toBe('')
  })

  it('saveMyNotes round-trips and setMeetingTemplate persists templateId', async () => {
    await createMeeting('m3')
    await service.saveMyNotes('m3', 'my thoughts')
    expect(await service.getMyNotes('m3')).toBe('my thoughts')
    await service.setMeetingTemplate('m3', 'standup')
    expect((await service.getMeeting('m3')).templateId).toBe('standup')
  })

  it('backs up a corrupt templates.json and returns []', async () => {
    await writeFile(join(testDir, 'templates.json'), '{not json', 'utf-8')
    expect(await service.getUserTemplates()).toEqual([])
    const backups = (await readdir(testDir)).filter((name) =>
      name.startsWith('templates.json.corrupt-')
    )
    expect(backups).toHaveLength(1)
    expect(await readFile(join(testDir, backups[0]), 'utf-8')).toBe('{not json')
  })
})
