export const SILENCE_RMS = 0.005
export const CLIP_PEAK = 0.99
export const LEVEL_INTERVAL_MS = 100
export const SILENCE_WARNING_MS = 10_000

export function rmsFromFloat32(samples: Float32Array): { rms: number; peak: number } {
  if (samples.length === 0) return { rms: 0, peak: 0 }
  let sumOfSquares = 0
  let peak = 0
  for (const sample of samples) {
    sumOfSquares += sample * sample
    peak = Math.max(peak, Math.abs(sample))
  }
  return { rms: Math.sqrt(sumOfSquares / samples.length), peak }
}

export function rmsFromInt16(chunk: Uint8Array): { rms: number; peak: number } {
  const sampleCount = Math.floor(chunk.length / 2)
  if (sampleCount === 0) return { rms: 0, peak: 0 }
  const view = new DataView(chunk.buffer, chunk.byteOffset, sampleCount * 2)
  let sumOfSquares = 0
  let peak = 0
  for (let index = 0; index < sampleCount; index++) {
    const sample = view.getInt16(index * 2, true) / 32768
    sumOfSquares += sample * sample
    peak = Math.max(peak, Math.abs(sample))
  }
  return { rms: Math.sqrt(sumOfSquares / sampleCount), peak }
}

export function levelToMeter(rms: number): number {
  if (rms <= 0) return 0
  return Math.min(1, Math.max(0, (20 * Math.log10(rms) + 60) / 60))
}

export function createLevelThrottle(
  intervalMs: number,
  now: () => number = Date.now
): (emit: () => void) => void {
  let lastEmittedAt = -Infinity
  return (emit) => {
    const currentTime = now()
    if (currentTime - lastEmittedAt < intervalMs) return
    lastEmittedAt = currentTime
    emit()
  }
}

export function isSourceSilent(
  lastHeardAt: number | null,
  recordingStartedAt: number,
  now: number
): boolean {
  return now - (lastHeardAt ?? recordingStartedAt) > SILENCE_WARNING_MS
}
