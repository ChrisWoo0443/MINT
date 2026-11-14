import { useRecordingClock } from '../lib/recording-clock'

interface RecordPillProps {
  isRecording: boolean
  recordingStartedAt: number | null
  canRecord: boolean
  startError: string | null
  onStart: () => void
  onStop: () => void
  onShowLive: () => void
}

export function RecordPill({
  isRecording,
  recordingStartedAt,
  canRecord,
  startError,
  onStart,
  onStop,
  onShowLive
}: RecordPillProps): React.JSX.Element {
  const recordingClock = useRecordingClock(isRecording, recordingStartedAt)

  return (
    <div className="record-pill-dock">
      <div role="alert">
        {startError && <p className="error callout callout-error">{startError}</p>}
      </div>
      {!canRecord && !isRecording && (
        <p className="settings-hint">
          To record, add a Deepgram API key in Settings or switch to the Local provider.
        </p>
      )}
      {isRecording ? (
        <div className="record-pill record-pill-recording">
          <button
            className="record-pill-live"
            aria-label={`Recording ${recordingClock}, return to live view`}
            onClick={onShowLive}
          >
            <span className="live-dot" aria-hidden="true" />
            Recording
            <span className="record-pill-time">{recordingClock}</span>
          </button>
          <button className="record-pill-stop" onClick={onStop}>
            Stop
          </button>
        </div>
      ) : (
        <button className="record-pill" title="Record (⌘R)" onClick={onStart} disabled={!canRecord}>
          Start recording
          <kbd aria-hidden="true">⌘R</kbd>
        </button>
      )}
    </div>
  )
}
