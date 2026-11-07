import { describe, it, expect, vi } from 'vitest'

vi.mock('electron', () => ({
  app: { getPath: () => '/tmp/mint-test' }
}))

vi.mock('fs/promises', async () => {
  const actual = await vi.importActual<typeof import('fs/promises')>('fs/promises')
  return { ...actual, appendFile: vi.fn().mockResolvedValue(undefined) }
})

describe('getFullTranscript timestamp format', () => {
  it('includes [mm:ss] timestamps in transcript lines', async () => {
    const { LocalStorageService } = await import('../src/main/services/local-storage')
    const service = new LocalStorageService('/tmp/mint-test')

    await (service as never)['insertTranscriptChunk'](
      'test-meeting',
      'Alice',
      'Hello everyone',
      65,
      67
    )

    const transcript = await service.getFullTranscript('test-meeting')
    expect(transcript).toContain('[01:05] Alice: Hello everyone')
  })

  it('falls back to Unknown when speaker is null', async () => {
    const { LocalStorageService } = await import('../src/main/services/local-storage')
    const service = new LocalStorageService('/tmp/mint-test')

    await (service as never)['insertTranscriptChunk']('test-meeting', null, 'Testing', 0, 1)

    const transcript = await service.getFullTranscript('test-meeting')
    expect(transcript).toContain('[00:00] Unknown: Testing')
  })
})
