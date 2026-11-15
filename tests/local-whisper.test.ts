import { describe, it, expect, vi, afterEach } from 'vitest'
import { LocalWhisperService } from '../src/main/services/local-whisper'
import type { WhisperEngine, WhisperEngineJob } from '../src/main/services/whisper-engine'
import type { TranscriptResult } from '../src/main/services/transcription'

const SAMPLE_RATE = 16000
const CHUNK_MS = 250

function trailingSilenceMs(pcm: Float32Array): number {
  let last = pcm.length
  while (last > 0 && Math.abs(pcm[last - 1]) < 0.01) last--
  return ((pcm.length - last) / SAMPLE_RATE) * 1000
}

function leadingSilenceMs(pcm: Float32Array): number {
  let first = 0
  while (first < pcm.length && Math.abs(pcm[first]) < 0.01) first++
  return (first / SAMPLE_RATE) * 1000
}

function hasSpeech(pcm: Float32Array): boolean {
  return pcm.some((sample) => Math.abs(sample) >= 0.01)
}

function makeFakeEngine(submittedJobs: WhisperEngineJob[]): WhisperEngine {
  return {
    submit: async (job: WhisperEngineJob) => {
      submittedJobs.push(job)
      const durationMs = Math.round((job.pcmFloat32.length / SAMPLE_RATE) * 1000)
      return { words: [{ text: 'hello', startMs: 0, endMs: durationMs }] }
    }
  } as unknown as WhisperEngine
}

async function feed(
  service: LocalWhisperService,
  durationMs: number,
  loud: boolean
): Promise<void> {
  for (let elapsed = 0; elapsed < durationMs; elapsed += CHUNK_MS) {
    const chunk = new Int16Array((SAMPLE_RATE * CHUNK_MS) / 1000)
    if (loud) chunk.fill(5000)
    service.sendAudio(Buffer.from(chunk.buffer))
    await vi.advanceTimersByTimeAsync(CHUNK_MS)
  }
}

describe('LocalWhisperService silence handling', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('never sends long pauses to whisper', async () => {
    vi.useFakeTimers()
    const submittedJobs: WhisperEngineJob[] = []
    const results: TranscriptResult[] = []
    const service = new LocalWhisperService(makeFakeEngine(submittedJobs))
    await service.startStreaming({} as never, 'Me', (result) => results.push(result))

    await feed(service, 3000, true)
    await feed(service, 10000, false)
    await feed(service, 3000, true)
    await feed(service, 2000, false)
    service.stopStreaming()

    expect(submittedJobs.length).toBeGreaterThan(0)
    for (const job of submittedJobs) {
      expect(hasSpeech(job.pcmFloat32)).toBe(true)
      expect(trailingSilenceMs(job.pcmFloat32)).toBeLessThanOrEqual(1000)
      expect(leadingSilenceMs(job.pcmFloat32)).toBeLessThanOrEqual(1000)
    }
    expect(results.filter((result) => result.isFinal).length).toBeGreaterThanOrEqual(2)
  })

  it('finalizes an utterance once the speaker pauses', async () => {
    vi.useFakeTimers()
    const submittedJobs: WhisperEngineJob[] = []
    const results: TranscriptResult[] = []
    const service = new LocalWhisperService(makeFakeEngine(submittedJobs))
    await service.startStreaming({} as never, 'Me', (result) => results.push(result))

    await feed(service, 2000, true)
    await feed(service, 2000, false)

    const finals = results.filter((result) => result.isFinal)
    expect(finals.length).toBe(1)
    expect(finals[0].timestampEnd).toBeLessThanOrEqual(3)
    service.stopStreaming()
  })
})
