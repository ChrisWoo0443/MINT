import { useEffect, useRef, useState } from 'react'
import { NoteLinesEditor, type NoteLinesHandle } from './NoteLinesEditor'
import { SILENCE_RMS, isSourceSilent, levelToMeter } from '../../../shared/audio-level'
import type { TranscriptionDegradedEvent, TranscriptionDegradedSource } from '../types/global'

interface TranscriptEntry {
  speaker: string | null
  content: string
  timestampStart: number
  isFinal: boolean
}

type DegradationStatus =
  | { kind: 'reconnecting'; attempt: number }
  | { kind: 'dropped'; droppedBytes: number }
  | { kind: 'terminal'; reason: string }

type DegradationBySource = Partial<Record<TranscriptionDegradedSource, DegradationStatus>>

type AudioSource = 'mic' | 'system'
interface SourceLevel {
  meter: number
  clipped: boolean
}

interface LiveRecordingProps {
  meetingId: string
  onStop: () => void
  initialTitle?: string
  isActive?: boolean
  onRenamed?: () => void
}

export function LiveRecording({
  meetingId,
  onStop,
  initialTitle = `Meeting — ${new Date().toLocaleString()}`,
  isActive = true,
  onRenamed
}: LiveRecordingProps): React.JSX.Element {
  const [title, setTitle] = useState(initialTitle)
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([])
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [degradation, setDegradation] = useState<DegradationBySource>({})
  const [myNotes, setMyNotes] = useState('')
  const [displayName] = useState(() => localStorage.getItem('displayName') || 'You')
  const transcriptFeedRef = useRef<HTMLDivElement>(null)
  const myNotesSaverRef = useRef<NoteLinesHandle>(null)
  const [levels, setLevels] = useState<Record<AudioSource, SourceLevel>>({
    mic: { meter: 0, clipped: false },
    system: { meter: 0, clipped: false }
  })
  const [silent, setSilent] = useState<Record<AudioSource, boolean>>({ mic: false, system: false })
  const startedAtRef = useRef(Date.now())
  const lastHeardAtRef = useRef<Record<AudioSource, number | null>>({ mic: null, system: null })
  const lastSavedTitleRef = useRef(title)

  useEffect(() => {
    const timer = setInterval(() => {
      setElapsedSeconds((s) => s + 1)
      const now = Date.now()
      const silentNow = (source: AudioSource): boolean =>
        isSourceSilent(lastHeardAtRef.current[source], startedAtRef.current, now)
      setSilent({ mic: silentNow('mic'), system: silentNow('system') })
    }, 1000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    return window.mintAPI.onAudioLevel((level) => {
      if (level.rms >= SILENCE_RMS) lastHeardAtRef.current[level.source] = Date.now()
      setLevels((prev) => ({
        ...prev,
        [level.source]: { meter: levelToMeter(level.rms), clipped: level.clipped }
      }))
    })
  }, [])

  const saveTitle = async (): Promise<void> => {
    const trimmedTitle = title.trim()
    if (!trimmedTitle || trimmedTitle === lastSavedTitleRef.current) return
    try {
      await window.mintAPI.renameMeeting(meetingId, trimmedTitle)
      lastSavedTitleRef.current = trimmedTitle
      onRenamed?.()
    } catch (error) {
      console.error('Failed to rename meeting:', error)
    }
  }

  // Stopping with ⌘R unmounts the view without a blur, so save a pending title on the way out.
  const saveTitleRef = useRef(saveTitle)
  useEffect(() => {
    saveTitleRef.current = saveTitle
  })
  useEffect(() => () => void saveTitleRef.current(), [])

  useEffect(() => {
    const cleanup = window.mintAPI.onTranscriptChunk((chunk) => {
      setTranscript((prev) => {
        const finalEntries = prev.filter((e) => e.isFinal)
        if (chunk.isFinal) {
          return [...finalEntries, { ...chunk }]
        }
        // Keep interim entries from other speakers, replace only this speaker's interim
        const otherInterims = prev.filter((e) => !e.isFinal && e.speaker !== chunk.speaker)
        return [...finalEntries, ...otherInterims, { ...chunk }]
      })
    })
    return cleanup
  }, [])

  useEffect(() => {
    const cleanupDegraded = window.mintAPI.onTranscriptionDegraded(
      (event: TranscriptionDegradedEvent) => {
        setDegradation((prev) => {
          const next: DegradationBySource = { ...prev }
          switch (event.kind) {
            case 'reconnecting':
              next[event.source] = { kind: 'reconnecting', attempt: event.attempt }
              break
            case 'recovered':
              delete next[event.source]
              break
            case 'dropped':
              next[event.source] = { kind: 'dropped', droppedBytes: event.droppedBytes }
              break
            case 'terminal':
              next[event.source] = { kind: 'terminal', reason: event.reason }
              break
          }
          return next
        })
      }
    )
    const cleanupStatus = window.mintAPI.onRecordingStatus((status) => {
      if (status === 'stopped' || status === 'error') {
        // Clear stale banners so they don't persist into the next meeting view.
        setDegradation({})
      }
    })
    return () => {
      cleanupDegraded()
      cleanupStatus()
    }
  }, [])

  // Hidden views lose their scroll position, so jump back to the latest line on return.
  // Scroll only the feed: scrollIntoView also scrolls every ancestor, which pushed the whole
  // live view (Stop included) up on short windows and snapped it back on every new line.
  useEffect(() => {
    const feed = transcriptFeedRef.current
    if (isActive && feed) feed.scrollTop = feed.scrollHeight
  }, [transcript, isActive])

  const formatTime = (seconds: number): string => {
    const minutes = Math.floor(seconds / 60)
      .toString()
      .padStart(2, '0')
    const remainingSeconds = (seconds % 60).toString().padStart(2, '0')
    return `${minutes}:${remainingSeconds}`
  }

  const degradationBanners = (
    Object.entries(degradation) as Array<[TranscriptionDegradedSource, DegradationStatus]>
  ).map(([source, status]) => {
    const sourceLabel = source === 'mic' ? 'Microphone' : 'System audio'
    let message: string
    let severity: 'warn' | 'error'
    switch (status.kind) {
      case 'reconnecting':
        message = `${sourceLabel}: reconnecting${
          status.attempt > 1 ? ` (attempt ${status.attempt})` : '…'
        }`
        severity = 'warn'
        break
      case 'dropped':
        message = `${sourceLabel}: audio dropped during reconnect (${Math.round(
          status.droppedBytes / 1024
        )} KB)`
        severity = 'warn'
        break
      case 'terminal':
        message = `${sourceLabel}: transcription stopped — ${status.reason}`
        severity = 'error'
        break
    }
    return (
      <div
        key={source}
        className={`transcription-degraded-banner transcription-degraded-${severity}`}
      >
        {message}
      </div>
    )
  })

  const otherSource: Record<AudioSource, AudioSource> = { mic: 'system', system: 'mic' }
  const meterRows: Array<[AudioSource, string, string]> = [
    ['mic', 'Microphone level', 'You'],
    ['system', 'Meeting audio level', 'Meeting']
  ]
  const meters = meterRows.map(([source, ariaLabel, text]) => (
    <div
      key={source}
      className={`audio-meter${levels[source].clipped ? ' clipping' : ''}`}
      role="meter"
      aria-label={ariaLabel}
      aria-valuemin={0}
      aria-valuemax={1}
      aria-valuenow={levels[source].meter}
    >
      <span className="audio-meter-label">{text}</span>
      <span className="audio-meter-track" aria-hidden="true">
        <span className="audio-meter-fill" style={{ width: `${levels[source].meter * 100}%` }} />
      </span>
      {silent[source] && lastHeardAtRef.current[otherSource[source]] !== null && (
        <span className="audio-meter-note">No audio</span>
      )}
    </div>
  ))

  return (
    <div className="live-recording">
      <div className="detail-toolbar">
        <div className="recording-status">
          <span className="recording-indicator" aria-hidden="true" />
          <span className="recording-label">Recording</span>
          <span className="recording-timer">{formatTime(elapsedSeconds)}</span>
        </div>
        <button
          className="stop-button"
          onClick={async () => {
            try {
              await myNotesSaverRef.current?.flush()
            } catch {
              // Stop must always stop; the editor shows the save error.
            } finally {
              onStop()
            }
          }}
        >
          Stop
        </button>
      </div>
      <input
        className="meeting-title-input"
        aria-label="Meeting title"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onBlur={() => void saveTitle()}
        onKeyDown={(e) => {
          if (e.key === 'Enter') void saveTitle()
        }}
      />
      <div className="audio-meters">{meters}</div>
      <div className="transcription-degraded-banners" role="status">
        {degradationBanners}
      </div>
      <div className="live-columns">
        <section className="live-panel transcript-panel" aria-labelledby="live-transcript-heading">
          <h3 id="live-transcript-heading" className="panel-title">
            Live transcript
          </h3>
          <div className="transcript-feed" ref={transcriptFeedRef}>
            {transcript.length === 0 && (
              <div className="listening">
                <span className="listening-bars" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                  <span />
                  <span />
                </span>
                <p>Listening — speech will appear here as it’s transcribed.</p>
              </div>
            )}
            {transcript.map((entry, index) => {
              const isSelf = entry.speaker === displayName
              const previousSpeaker = index > 0 ? transcript[index - 1].speaker : undefined
              const showSpeaker = entry.speaker && entry.speaker !== previousSpeaker
              return (
                <div
                  key={index}
                  className={`transcript-entry ${isSelf ? 'transcript-entry-self' : ''} ${
                    entry.isFinal ? '' : 'interim'
                  }`}
                >
                  {showSpeaker && <span className="speaker-label">{entry.speaker}</span>}
                  <span className="transcript-text">{entry.content}</span>
                </div>
              )
            })}
          </div>
        </section>
        <section className="live-panel live-notes-panel" aria-labelledby="live-notes-heading">
          <h3 id="live-notes-heading" className="panel-title">
            Your notes
          </h3>
          <NoteLinesEditor
            ref={myNotesSaverRef}
            meetingId={meetingId}
            text={myNotes}
            onTextChange={setMyNotes}
          />
        </section>
      </div>
    </div>
  )
}
