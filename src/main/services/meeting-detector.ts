import { execFile } from 'node:child_process'

// Zoom's in-meeting helper process; unverified on a real call, change here if wrong.
export const ZOOM_MEETING_PROCESS = 'CptHost'

export function isZoomMeetingActive(): Promise<boolean> {
  return new Promise((resolve) => {
    execFile('pgrep', ['-x', ZOOM_MEETING_PROCESS], (error) => resolve(!error))
  })
}

interface MeetingDetectorOptions {
  isMeetingActive: () => Promise<boolean>
  isRecording: () => boolean
  onMeetingStarted: () => void
  intervalMs?: number
}

export class MeetingDetector {
  private enabled = false
  private meetingWasActive = false
  private timer: ReturnType<typeof setInterval> | null = null

  constructor(private readonly options: MeetingDetectorOptions) {}

  setEnabled(enabled: boolean): void {
    if (enabled === this.enabled) return
    this.enabled = enabled
    this.meetingWasActive = false
    if (enabled) {
      this.timer = setInterval(() => void this.tick(), this.options.intervalMs ?? 5000)
    } else {
      this.stop()
    }
  }

  async tick(): Promise<void> {
    if (!this.enabled) return
    const meetingActive = await this.options.isMeetingActive()
    if (!this.enabled) return
    const meetingJustStarted = meetingActive && !this.meetingWasActive
    this.meetingWasActive = meetingActive
    if (meetingJustStarted && !this.options.isRecording()) {
      this.options.onMeetingStarted()
    }
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }
}
