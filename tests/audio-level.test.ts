import { describe, it, expect, vi } from 'vitest'
import {
  CLIP_PEAK,
  rmsFromInt16,
  rmsFromFloat32,
  levelToMeter,
  createLevelThrottle,
  isSourceSilent
} from '../src/shared/audio-level'

describe('audio-level', () => {
  it('returns zero for an empty or one-byte chunk', () => {
    expect(rmsFromInt16(new Uint8Array(0))).toEqual({ rms: 0, peak: 0 })
    expect(rmsFromInt16(new Uint8Array([7]))).toEqual({ rms: 0, peak: 0 })
  })
  it('reads little-endian PCM16 full scale as peak 1', () => {
    const chunk = new Uint8Array(new Int16Array([32767, -32768]).buffer)
    const { rms, peak } = rmsFromInt16(chunk)
    expect(peak).toBeGreaterThanOrEqual(CLIP_PEAK)
    expect(rms).toBeCloseTo(1, 2)
  })
  it('computes float RMS', () => {
    expect(rmsFromFloat32(new Float32Array([0.5, -0.5])).rms).toBeCloseTo(0.5, 5)
    expect(rmsFromFloat32(new Float32Array(0))).toEqual({ rms: 0, peak: 0 })
  })
  it('maps rms to a 0..1 meter on a 60 dB scale', () => {
    expect(levelToMeter(0)).toBe(0)
    expect(levelToMeter(1)).toBe(1)
    expect(levelToMeter(0.001)).toBeCloseTo(0, 5)
    expect(levelToMeter(0.1)).toBeCloseTo(2 / 3, 2)
  })
  it('throttles emits to one per interval', () => {
    let time = 0
    const throttle = createLevelThrottle(100, () => time)
    const emit = vi.fn()
    throttle(emit)
    time = 50
    throttle(emit)
    time = 120
    throttle(emit)
    expect(emit).toHaveBeenCalledTimes(2)
  })
  it('flags a source silent after ten seconds without sound', () => {
    expect(isSourceSilent(null, 0, 9_000)).toBe(false)
    expect(isSourceSilent(null, 0, 10_001)).toBe(true)
    expect(isSourceSilent(5_000, 0, 12_000)).toBe(false)
  })
})
