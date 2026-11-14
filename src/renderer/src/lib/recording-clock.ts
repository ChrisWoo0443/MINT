import { useEffect, useState } from 'react'

/** Elapsed recording time as MM:SS, ticking once a second while recording. */
export function useRecordingClock(isRecording: boolean, recordingStartedAt: number | null): string {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!isRecording) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [isRecording])
  const recordingSeconds =
    recordingStartedAt === null ? 0 : Math.max(0, Math.floor((now - recordingStartedAt) / 1000))
  return `${String(Math.floor(recordingSeconds / 60)).padStart(2, '0')}:${String(
    recordingSeconds % 60
  ).padStart(2, '0')}`
}
