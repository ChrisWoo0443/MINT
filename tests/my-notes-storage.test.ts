import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mkdir, rm, mkdtemp } from 'fs/promises'
import { join } from 'path'
import * as os from 'os'

vi.mock('electron', () => ({
  app: { getPath: () => '/tmp/mint-test' }
}))

import { LocalStorageService } from '../src/main/services/local-storage'

let testDir: string
let service: LocalStorageService

beforeEach(async () => {
  testDir = await mkdtemp(join(os.tmpdir(), 'mint-mynotes-test-'))
  await mkdir(join(testDir, 'mtg-1'))
  service = new LocalStorageService(testDir)
})

afterEach(async () => {
  await rm(testDir, { recursive: true, force: true })
})

describe('my notes storage', () => {
  it('getMyNotes returns empty string when missing', async () => {
    expect(await service.getMyNotes('mtg-1')).toBe('')
  })

  it('saveMyNotes then getMyNotes round-trips', async () => {
    await service.saveMyNotes('mtg-1', 'ask about budget')
    expect(await service.getMyNotes('mtg-1')).toBe('ask about budget')
  })
})
