import { describe, it, expect } from 'vitest'
import { MeetingDetector } from '../src/main/services/meeting-detector'

function setup(): {
  detector: MeetingDetector
  state: { active: boolean; recording: boolean }
  started: { count: number }
} {
  const state = { active: false, recording: false }
  const started = { count: 0 }
  const detector = new MeetingDetector({
    isMeetingActive: async () => state.active,
    isRecording: () => state.recording,
    onMeetingStarted: () => {
      started.count++
    }
  })
  detector.setEnabled(true)
  return { detector, state, started }
}

describe('MeetingDetector', () => {
  it('fires once when a meeting starts', async () => {
    const { detector, state, started } = setup()
    await detector.tick()
    state.active = true
    await detector.tick()
    expect(started.count).toBe(1)
    detector.stop()
  })

  it('does not fire again while the meeting continues', async () => {
    const { detector, state, started } = setup()
    state.active = true
    await detector.tick()
    await detector.tick()
    await detector.tick()
    expect(started.count).toBe(1)
    detector.stop()
  })

  it('fires again for the next meeting after it ends', async () => {
    const { detector, state, started } = setup()
    state.active = true
    await detector.tick()
    state.active = false
    await detector.tick()
    state.active = true
    await detector.tick()
    expect(started.count).toBe(2)
    detector.stop()
  })

  it('does not fire while recording', async () => {
    const { detector, state, started } = setup()
    state.recording = true
    state.active = true
    await detector.tick()
    state.recording = false
    await detector.tick()
    expect(started.count).toBe(0)
    detector.stop()
  })

  it('does not fire when disabled', async () => {
    const { detector, state, started } = setup()
    detector.setEnabled(false)
    state.active = true
    await detector.tick()
    expect(started.count).toBe(0)
    detector.stop()
  })

  it('treats the first tick after enabling as a transition only if meeting is active', async () => {
    const { detector, state, started } = setup()
    detector.setEnabled(false)
    state.active = true
    detector.setEnabled(true)
    await detector.tick()
    expect(started.count).toBe(1)
    detector.setEnabled(false)
    state.active = false
    detector.setEnabled(true)
    await detector.tick()
    expect(started.count).toBe(1)
    detector.stop()
  })
})
