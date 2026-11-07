import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { rm, mkdtemp, readdir, readFile, writeFile } from 'fs/promises'
import { join } from 'path'
import * as os from 'os'

vi.mock('electron', () => ({
  app: { getPath: () => '/tmp/mint-test' }
}))

import { LocalStorageService } from '../src/main/services/local-storage'

let testDir: string
let service: LocalStorageService

beforeEach(async () => {
  testDir = await mkdtemp(join(os.tmpdir(), 'mint-chats-test-'))
  service = new LocalStorageService(testDir)
})

afterEach(async () => {
  await rm(testDir, { recursive: true, force: true })
})

describe('chats storage', () => {
  it('returns [] when chats.json missing', async () => {
    expect(await service.getChats()).toEqual([])
  })

  it('saves and reads chats', async () => {
    const chats = [
      {
        id: 'chat-1',
        title: 'Q',
        createdAt: '2026-01-01T00:00:00.000Z',
        messages: [{ role: 'user' as const, content: 'Q' }]
      }
    ]
    await service.saveChats(chats)
    expect(await service.getChats()).toEqual(chats)
  })

  it('backs up a corrupt chats.json and returns []', async () => {
    await writeFile(join(testDir, 'chats.json'), '{not json', 'utf-8')
    expect(await service.getChats()).toEqual([])
    const backups = (await readdir(testDir)).filter((name) =>
      name.startsWith('chats.json.corrupt-')
    )
    expect(backups).toHaveLength(1)
    expect(await readFile(join(testDir, backups[0]), 'utf-8')).toBe('{not json')
  })
})
