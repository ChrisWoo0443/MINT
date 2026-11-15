import { describe, it, expect } from 'vitest'
import { reconcile, findSpeechEnd, type ReconcileState } from '../src/main/services/rolling-window'

describe('reconcile', () => {
  it('emits interim for the first window result', () => {
    const state: ReconcileState = {
      committedText: '',
      committedAudioEndMs: 0,
      previousInterim: null,
      stabilityCounts: new Map()
    }
    const newWords = [
      { text: 'hello', endMs: 500 },
      { text: 'world', endMs: 1000 }
    ]
    const result = reconcile(state, newWords)
    expect(result.finalEmissions).toEqual([])
    expect(result.interim).toEqual({ text: 'hello world', endMs: 1000 })
    expect(result.newState.previousInterim).toEqual(newWords)
    expect(result.newState.committedAudioEndMs).toBe(0)
  })

  it('emits final for words stable across two consecutive windows', () => {
    const firstWords = [
      { text: 'hello', endMs: 500 },
      { text: 'world', endMs: 1000 }
    ]
    const stateAfterFirst: ReconcileState = {
      committedText: '',
      committedAudioEndMs: 0,
      previousInterim: firstWords,
      stabilityCounts: new Map([
        ['0:hello', 1],
        ['1:world', 1]
      ])
    }
    const secondWords = [
      { text: 'hello', endMs: 500 },
      { text: 'world', endMs: 1000 },
      { text: 'today', endMs: 1400 }
    ]
    const result = reconcile(stateAfterFirst, secondWords)
    expect(result.finalEmissions).toHaveLength(1)
    expect(result.finalEmissions[0].text).toBe('hello world')
    expect(result.finalEmissions[0].endMs).toBe(1000)
    expect(result.newState.committedAudioEndMs).toBe(1000)
    expect(result.newState.committedText).toBe('hello world')
    expect(result.interim?.text).toBe('today')
  })

  it('does not commit words that changed between windows', () => {
    const stateAfterFirst: ReconcileState = {
      committedText: '',
      committedAudioEndMs: 0,
      previousInterim: [
        { text: 'hello', endMs: 500 },
        { text: 'word', endMs: 1000 }
      ],
      stabilityCounts: new Map([
        ['0:hello', 1],
        ['1:word', 1]
      ])
    }
    const correctedWords = [
      { text: 'hello', endMs: 500 },
      { text: 'world', endMs: 1000 }
    ]
    const result = reconcile(stateAfterFirst, correctedWords)
    expect(result.finalEmissions).toEqual([])
    expect(result.newState.committedAudioEndMs).toBe(0)
  })

  it('appends to existing committedText when emitting additional finals', () => {
    const state: ReconcileState = {
      committedText: 'hello world',
      committedAudioEndMs: 1000,
      previousInterim: [
        { text: 'today', endMs: 1400 },
        { text: 'friend', endMs: 1800 }
      ],
      stabilityCounts: new Map([
        ['0:today', 1],
        ['1:friend', 1]
      ])
    }
    const result = reconcile(state, [
      { text: 'today', endMs: 1400 },
      { text: 'friend', endMs: 1800 },
      { text: 'how', endMs: 2200 }
    ])
    expect(result.finalEmissions).toHaveLength(1)
    expect(result.finalEmissions[0].text).toBe('today friend')
    expect(result.finalEmissions[0].endMs).toBe(1800)
    expect(result.newState.committedText).toBe('hello world today friend')
    expect(result.newState.committedAudioEndMs).toBe(1800)
    expect(result.interim?.text).toBe('how')
  })

  it('returns empty result when newWords is empty', () => {
    const state: ReconcileState = {
      committedText: '',
      committedAudioEndMs: 0,
      previousInterim: null,
      stabilityCounts: new Map()
    }
    const result = reconcile(state, [])
    expect(result.finalEmissions).toEqual([])
    expect(result.interim).toBeNull()
  })
})

describe('findSpeechEnd', () => {
  const thresholdRms = 0.005

  it('returns 0 when there is no speech', () => {
    expect(findSpeechEnd(new Int16Array(16000), thresholdRms)).toBe(0)
  })

  it('returns the end of the last loud frame, ignoring trailing silence', () => {
    const samples = new Int16Array(16000 * 3)
    samples.fill(5000, 0, 16000)
    const speechEnd = findSpeechEnd(samples, thresholdRms)
    expect(speechEnd).toBeGreaterThanOrEqual(16000)
    expect(speechEnd).toBeLessThanOrEqual(16000 + 480)
  })

  it('finds speech after a long pause', () => {
    const samples = new Int16Array(16000 * 3)
    samples.fill(5000, 32000, 40000)
    expect(findSpeechEnd(samples, thresholdRms)).toBeGreaterThanOrEqual(40000)
  })

  it('returns the full length when speech runs to the end', () => {
    const samples = new Int16Array(16000).fill(5000)
    expect(findSpeechEnd(samples, thresholdRms)).toBe(16000)
  })
})
