import { useState, useEffect, useRef } from 'react'
import { MeetingList } from './components/MeetingList'
import { MeetingDetail } from './components/MeetingDetail'
import { LiveRecording } from './components/LiveRecording'
import { OverlayRecording } from './components/OverlayRecording'
import { AskPage } from './components/AskPage'
import { Settings } from './components/Settings'
import { AudioSetup } from './components/AudioSetup'
import { BrandMark } from './components/BrandMark'

type View = 'meetings' | 'recording' | 'detail' | 'ask' | 'settings'

const isOverlay = new URLSearchParams(window.location.search).get('overlay') === '1'

const storedTranscriptionProvider = localStorage.getItem('transcriptionProvider')
if (!storedTranscriptionProvider) {
  const existingDeepgramKey = localStorage.getItem('deepgramApiKey')
  if (existingDeepgramKey && existingDeepgramKey.trim().length > 0) {
    localStorage.setItem('transcriptionProvider', 'deepgram')
  } else {
    localStorage.setItem('transcriptionProvider', 'local')
  }
}

function App(): React.JSX.Element {
  if (isOverlay) {
    return <OverlayRecording />
  }

  return <MainApp />
}

function MainApp(): React.JSX.Element {
  const [view, setView] = useState<View>('meetings')
  const [selectedMeetingId, setSelectedMeetingId] = useState<string | null>(null)
  const [askChatId, setAskChatId] = useState<string | null>(null)
  const [detailReturnView, setDetailReturnView] = useState<View>('meetings')
  const [highlightQuery, setHighlightQuery] = useState<string | null>(null)
  const [meetingListKey, setMeetingListKey] = useState(0)
  const [isRecording, setIsRecording] = useState(false)
  const [recordingMeetingId, setRecordingMeetingId] = useState<string | null>(null)
  const [startError, setStartError] = useState<string | null>(null)
  const mainRef = useRef<HTMLElement>(null)
  const previousViewRef = useRef<View>(view)
  const [onboardingComplete, setOnboardingComplete] = useState(
    () => localStorage.getItem('onboardingComplete') === 'true'
  )

  const startingRef = useRef(false)

  const startRecording = async (title: string): Promise<void> => {
    if (startingRef.current) return
    startingRef.current = true
    setStartError(null)
    try {
      const userName = localStorage.getItem('displayName') || 'You'
      const transcriptionProvider =
        (localStorage.getItem('transcriptionProvider') as 'local' | 'deepgram' | null) ?? 'local'
      const whisperModel =
        (localStorage.getItem('whisperModel') as
          | 'tiny.en'
          | 'base.en'
          | 'small.en'
          | 'medium.en'
          | null) ?? 'small.en'
      const startedMeetingId = await window.mintAPI.startRecording({
        title,
        userName,
        micDeviceId: localStorage.getItem('micDeviceId') || undefined,
        deepgramApiKey: localStorage.getItem('deepgramApiKey') || undefined,
        transcriptionProvider,
        whisperModel
      })
      setRecordingMeetingId(startedMeetingId)
      setIsRecording(true)
      setView('recording')
    } catch (error) {
      console.error('Failed to start recording:', error)
      setStartError(
        'Unable to start recording. Check microphone access and your transcription settings, then try again.'
      )
    } finally {
      startingRef.current = false
    }
  }

  // The detector callback is registered once, so it reads the latest state through a ref.
  const detectorStartRef = useRef<() => void>(() => {})
  useEffect(() => {
    detectorStartRef.current = () => {
      if (isRecording || !onboardingComplete) return
      void startRecording(`Zoom meeting — ${new Date().toLocaleString()}`)
    }
  })

  useEffect(() => {
    window.mintAPI.detector.setEnabled(
      onboardingComplete && localStorage.getItem('detectZoomMeetings') !== 'false'
    )
    return window.mintAPI.detector.onStartRecording(() => detectorStartRef.current())
  }, [onboardingComplete])

  useEffect(() => {
    if (!isRecording) return

    const cleanupBlur = window.mintAPI.onWindowBlur(() => {
      window.mintAPI.showOverlay()
    })

    const cleanupFocus = window.mintAPI.onWindowFocus(() => {
      window.mintAPI.hideOverlay()
    })

    const cleanupStatus = window.mintAPI.onRecordingStatus((status) => {
      if (status === 'stopped') {
        setIsRecording(false)
        setMeetingListKey((k) => k + 1)
        setView('meetings')
      }
    })

    return () => {
      cleanupBlur()
      cleanupFocus()
      cleanupStatus()
    }
  }, [isRecording])

  // Views swap without a page load, so move focus to the new view like a navigation would.
  useEffect(() => {
    if (previousViewRef.current === view) return
    previousViewRef.current = view
    mainRef.current?.focus()
  }, [view])

  const handleOnboardingComplete = (displayName: string): void => {
    localStorage.setItem('displayName', displayName)
    localStorage.setItem('onboardingComplete', 'true')
    setOnboardingComplete(true)
  }

  if (!onboardingComplete) {
    return <AudioSetup onComplete={handleOnboardingComplete} />
  }

  const stopRecording = (): void => {
    window.mintAPI.stopRecording()
    setIsRecording(false)
    window.mintAPI.destroyOverlay()
    setMeetingListKey((k) => k + 1)
    setView('meetings')
  }

  const renderContent = (): React.JSX.Element | null => {
    // The live view stays mounted below while recording, so its transcript survives navigation.
    if (view === 'recording' && isRecording) return null

    if (view === 'detail' && selectedMeetingId) {
      return (
        <MeetingDetail
          meetingId={selectedMeetingId}
          highlightQuery={highlightQuery}
          onBack={() => setView(detailReturnView)}
        />
      )
    }

    if (view === 'ask') {
      return (
        <AskPage
          initialChatId={askChatId}
          onActiveChatChange={setAskChatId}
          onOpenMeeting={(meetingId) => {
            setSelectedMeetingId(meetingId)
            setHighlightQuery(null)
            setDetailReturnView('ask')
            setView('detail')
          }}
        />
      )
    }

    if (view === 'settings') {
      return (
        <Settings
          onRerunOnboarding={() => {
            localStorage.removeItem('onboardingComplete')
            setOnboardingComplete(false)
          }}
          onResetApp={() => {
            localStorage.clear()
            setOnboardingComplete(false)
          }}
        />
      )
    }

    return (
      <MeetingList
        key={meetingListKey}
        onContinueInAsk={(chatId) => {
          setAskChatId(chatId)
          setView('ask')
        }}
        onSelectMeeting={(meetingId, searchQuery) => {
          setDetailReturnView('meetings')
          setSelectedMeetingId(meetingId)
          setHighlightQuery(searchQuery && searchQuery.length > 0 ? searchQuery : null)
          setView('detail')
        }}
        startError={startError}
        isRecording={isRecording}
        onReturnToRecording={() => setView('recording')}
        onStartRecording={() => startRecording(`Meeting — ${new Date().toLocaleString()}`)}
      />
    )
  }

  const isAskView = view === 'ask' || (view === 'detail' && detailReturnView === 'ask')
  const isMeetingsView =
    view === 'meetings' || view === 'recording' || (view === 'detail' && !isAskView)

  return (
    <div className="app-layout">
      <div className="titlebar-drag" aria-hidden="true" />
      <nav className="sidebar" aria-label="Main">
        <div className="sidebar-brand">
          <BrandMark size={26} />
          <span className="sidebar-brand-name">MINT</span>
        </div>
        <div className="sidebar-nav">
          <button
            className={`nav-item nav-meetings ${isMeetingsView ? 'active' : ''}`}
            aria-current={isMeetingsView ? 'page' : undefined}
            onClick={() => setView('meetings')}
          >
            Meetings
          </button>
          <button
            className={`nav-item nav-ask ${isAskView ? 'active' : ''}`}
            aria-current={isAskView ? 'page' : undefined}
            onClick={() => {
              setAskChatId(null)
              setView('ask')
            }}
          >
            Ask
          </button>
          <button
            className={`nav-item nav-settings ${view === 'settings' ? 'active' : ''}`}
            aria-current={view === 'settings' ? 'page' : undefined}
            onClick={() => setView('settings')}
          >
            Settings
          </button>
        </div>
        {isRecording && view !== 'recording' && (
          <button className="sidebar-recording" onClick={() => setView('recording')}>
            <span className="sidebar-recording-dot" aria-hidden="true" />
            Return to recording
          </button>
        )}
        <div className="sidebar-footer">
          <span className="sidebar-avatar" aria-hidden="true">
            {(localStorage.getItem('displayName') || 'You').trim().charAt(0).toUpperCase()}
          </span>
          <span className="sidebar-user">{localStorage.getItem('displayName') || 'You'}</span>
        </div>
      </nav>
      <main className="main-content" ref={mainRef} tabIndex={-1}>
        {isRecording && recordingMeetingId && (
          <div className="live-recording-host" hidden={view !== 'recording'}>
            <LiveRecording
              meetingId={recordingMeetingId}
              onStop={stopRecording}
              isActive={view === 'recording'}
            />
          </div>
        )}
        {renderContent()}
      </main>
    </div>
  )
}

export default App
