import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mkdir, rm, mkdtemp, writeFile, readFile } from 'fs/promises'
import { join } from 'path'
import * as os from 'os'

vi.mock('electron', () => ({
  app: { getPath: () => '/tmp/mint-test' }
}))

import { LocalStorageService } from '../src/main/services/local-storage'

let testDir: string
let service: LocalStorageService

const START = '2026-02-26T19:45:45.000Z'
const secondsAfterStart = (seconds: number): string =>
  new Date(new Date(START).getTime() + seconds * 1000).toISOString()

async function writeMeeting(id: string, endedAt: string, transcriptLines: string[]): Promise<void> {
  await mkdir(join(testDir, id))
  await writeFile(
    join(testDir, id, 'metadata.json'),
    JSON.stringify({ id, title: id, status: 'completed', startedAt: START, endedAt })
  )
  await writeFile(
    join(testDir, id, 'transcript.md'),
    `# Transcript\n\n${transcriptLines.join('\n')}\n`
  )
}

beforeEach(async () => {
  testDir = await mkdtemp(join(os.tmpdir(), 'mint-length-test-'))
  service = new LocalStorageService(testDir)
})

afterEach(async () => {
  await rm(testDir, { recursive: true, force: true })
})

describe('meeting length repair', () => {
  it('pulls an end time stamped at note generation back to the end of the transcript', async () => {
    await writeMeeting('m1', '2026-05-08T19:57:18.915Z', [
      '[00:05] **Chris**: Hello',
      '[22:45] **Meeting Users**: Thanks, bye'
    ])
    const [meeting] = await service.listMeetings()
    expect(meeting.endedAt).toBe(secondsAfterStart(22 * 60 + 45))
    const saved = JSON.parse(await readFile(join(testDir, 'm1', 'metadata.json'), 'utf-8'))
    expect(saved.endedAt).toBe(secondsAfterStart(22 * 60 + 45))
  })

  it('leaves a long meeting alone when its transcript runs to the end', async () => {
    const endedAt = secondsAfterStart(130 * 60)
    await writeMeeting('m2', endedAt, [
      '[00:05] **Chris**: Hello',
      '[129:30] **Chris**: Wrapping up'
    ])
    const [meeting] = await service.listMeetings()
    expect(meeting.endedAt).toBe(endedAt)
  })

  it('leaves meetings without transcript lines alone', async () => {
    const endedAt = secondsAfterStart(5 * 3600)
    await writeMeeting('m3', endedAt, [])
    const [meeting] = await service.listMeetings()
    expect(meeting.endedAt).toBe(endedAt)
  })

  it('reads transcript timestamps past 99 minutes', async () => {
    await writeMeeting('m4', secondsAfterStart(120 * 60), ['[105:07] **Chris**: Still going'])
    const [entry] = await service.getTranscripts('m4')
    expect(entry.timestampStart).toBe(105 * 60 + 7)
  })
})
