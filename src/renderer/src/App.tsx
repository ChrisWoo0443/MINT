import { useState, useEffect, useRef } from 'react'
import { MeetingList } from './components/MeetingList'
import { MeetingDetail } from './components/MeetingDetail'
import { LiveRecording } from './components/LiveRecording'
import { OverlayRecording } from './components/OverlayRecording'
import { AskPage } from './components/AskPage'
import { Settings } from './components/Settings'
import { AudioSetup } from './components/AudioSetup'
import { Sidebar } from './components/Sidebar'
import { QuickAnswerPane } from './components/QuickAnswerPane'
import { RecordPill } from './components/RecordPill'
import { SettingsDialog } from './components/SettingsDialog'
import { PaneResizer } from './components/PaneResizer'
import { PANE_LIMITS, usePaneWidth } from './lib/pane-width'
import { useLibrary } from './lib/use-library'
import { getAiConfig } from './lib/ai-config'
import { isCurrentQuery } from './lib/ask-state'
import {
  adjacentMeetingId,
  groupMeetings,
  resolveSectionFilter,
  selectionAfterDelete,
  visibleMeetingIds
} from './lib/meeting-groups'
import {
  isEditableTarget,
  isInDetailPane,
  listKeyAction,
  meetingMenuArgs,
  type RenameRequest
} from './lib/shortcuts'
import type { MeetingMenuAction, MenuCommand, MenuPosition } from '../../shared/api-types'
import type { AskChat } from '../../shared/api-types'

type View = 'meetings' | 'ask'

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
  // Reset remounts the workspace so library state re-reads the cleared storage.
  const [workspaceKey, setWorkspaceKey] = useState(0)
  if (isOverlay) {
    return <OverlayRecording />
  }

  return <MainApp key={workspaceKey} onReset={() => setWorkspaceKey((key) => key + 1)} />
}

function MainApp({ onReset }: { onReset: () => void }): React.JSX.Element {
  const library = useLibrary()
  const [view, setView] = useState<View>('meetings')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [sidebarWidth, setSidebarWidth] = usePaneWidth('sidebarWidth', PANE_LIMITS.sidebar)
  const [listWidth, setListWidth] = usePaneWidth('listWidth', PANE_LIMITS.list)
  const [sectionFilterState, setSectionFilter] = useState<string | null>(null)
  const [selectedMeetingId, setSelectedMeetingId] = useState<string | null>(null)
  const [highlightQuery, setHighlightQuery] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [quickAnswer, setQuickAnswer] = useState<AskChat | null>(null)
  const [asking, setAsking] = useState(false)
  const [askError, setAskError] = useState<string | null>(null)
  const [askChatId, setAskChatId] = useState<string | null>(null)
  const [renamingSectionId, setRenamingSectionId] = useState<string | null>(null)
  const [isRecording, setIsRecording] = useState(false)
  const [recordingMeetingId, setRecordingMeetingId] = useState<string | null>(null)
  const [recordingTitle, setRecordingTitle] = useState('')
  const [renameRequest, setRenameRequest] = useState<RenameRequest | null>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const renameNonceRef = useRef(0)
  const [recordingStartedAt, setRecordingStartedAt] = useState<number | null>(null)
  const [startError, setStartError] = useState<string | null>(null)
  const mainRef = useRef<HTMLElement>(null)
  const previousViewRef = useRef<View>(view)
  const searchQueryRef = useRef(searchQuery)
  // The ids MeetingList shows, search results included, for arrow keys and the delete fallback.
  const visibleIdsRef = useRef<string[]>([])
  const [onboardingComplete, setOnboardingComplete] = useState(
    () => localStorage.getItem('onboardingComplete') === 'true'
  )

  const sectionFilter = resolveSectionFilter(sectionFilterState, library.customSections)
  const firstMeetingId =
    visibleMeetingIds(
      groupMeetings(library.meetings, {
        sectionAssignments: library.sectionAssignments,
        filterSectionId: null
      })
    )[0] ?? null

  // Select the most recent meeting on first load, and fall back to it when the selection disappears.
  useEffect(() => {
    setSelectedMeetingId((current) =>
      current !== null && library.meetings.some((meeting) => meeting.id === current)
        ? current
        : firstMeetingId
    )
  }, [library.meetings, firstMeetingId])

  // The list no longer remounts, so pick up folder or tag changes made elsewhere on return.
  const { reload } = library
  useEffect(() => {
    if (view === 'meetings' && onboardingComplete) void reload()
  }, [view, onboardingComplete, reload])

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
      setRecordingTitle(title)
      setRecordingStartedAt(Date.now())
      setIsRecording(true)
      setSectionFilter(null)
      setQuickAnswer(null)
      setView('meetings')
      // Select after the reload so the new row exists and the fallback keeps it.
      library
        .reload()
        .catch((error) => console.error('Failed to reload meetings:', error))
        .then(() => setSelectedMeetingId(startedMeetingId))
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
        void reload()
      }
    })

    return () => {
      cleanupBlur()
      cleanupFocus()
      cleanupStatus()
    }
  }, [isRecording, reload])

  // Views swap without a page load, so move focus to the new view like a navigation would.
  useEffect(() => {
    if (previousViewRef.current === view) return
    previousViewRef.current = view
    mainRef.current?.focus()
  }, [view])

  useEffect(() => {
    searchQueryRef.current = searchQuery
    setQuickAnswer(null)
    setAskError(null)
  }, [searchQuery])

  const handleOnboardingComplete = (displayName: string): void => {
    localStorage.setItem('displayName', displayName)
    localStorage.setItem('onboardingComplete', 'true')
    setOnboardingComplete(true)
  }

  const transcriptionProvider = localStorage.getItem('transcriptionProvider') || 'local'
  const canRecord =
    transcriptionProvider === 'local' || Boolean(localStorage.getItem('deepgramApiKey'))

  const stopRecording = async (): Promise<void> => {
    window.mintAPI.destroyOverlay()
    try {
      await window.mintAPI.stopRecording()
    } finally {
      // Swap to the detail view only once main has written the final status and end time.
      setIsRecording(false)
      await reload()
    }
  }

  const askAboutQuery = async (): Promise<void> => {
    const question = searchQuery.trim()
    if (!question || asking) return
    setAsking(true)
    setAskError(null)
    setQuickAnswer(null)
    try {
      const answer = await window.mintAPI.ask.send({ question, ai: getAiConfig() })
      if (isCurrentQuery(question, searchQueryRef.current)) setQuickAnswer(answer)
    } catch (error) {
      if (isCurrentQuery(question, searchQueryRef.current)) {
        setAskError(error instanceof Error ? error.message : 'Unable to get an answer. Try again.')
      }
    } finally {
      setAsking(false)
    }
  }

  const selectMeeting = (meetingId: string, query?: string): void => {
    setSelectedMeetingId(meetingId)
    // A pending rename belongs to one meeting; drop it when another is selected.
    setRenameRequest((request) => (request?.meetingId === meetingId ? request : null))
    setHighlightQuery(query && query.length > 0 ? query : null)
    setQuickAnswer(null)
  }

  const openMeetingFromAsk = (meetingId: string): void => {
    setView('meetings')
    setSectionFilter(null)
    selectMeeting(meetingId)
  }

  const handleDeleted = (meetingId: string): void => {
    const visibleIdsBeforeRemoval = visibleIdsRef.current
    library.removeMeeting(meetingId)
    setSelectedMeetingId((current) =>
      selectionAfterDelete(current, meetingId, visibleIdsBeforeRemoval)
    )
  }

  const navigate = (target: View): void => {
    if (target === 'meetings') {
      setSectionFilter(null)
      setQuickAnswer(null)
      // Returning to Meetings while recording goes back to the live view.
      if (isRecording && recordingMeetingId) setSelectedMeetingId(recordingMeetingId)
    }
    if (target === 'ask') setAskChatId(null)
    setSettingsOpen(false)
    setView(target)
  }

  const confirmAndDeleteMeeting = async (meetingId: string): Promise<void> => {
    const title =
      library.meetings.find((meeting) => meeting.id === meetingId)?.title ?? 'this meeting'
    const confirmed = await window.mintAPI.confirm({
      message: `Delete “${title}”?`,
      detail: 'Its transcript and notes will be permanently deleted.',
      confirmLabel: 'Delete Meeting'
    })
    if (!confirmed) return
    await window.mintAPI.deleteMeeting(meetingId)
    handleDeleted(meetingId)
  }

  const toggleRecording = (): void => {
    if (isRecording) void stopRecording()
    else if (canRecord) void startRecording(`Meeting — ${new Date().toLocaleString()}`)
  }

  const showMeetingMenu = async (meetingId: string, position?: MenuPosition): Promise<void> => {
    const meeting = library.meetings.find((candidate) => candidate.id === meetingId)
    if (!meeting) return
    const action: MeetingMenuAction | null = await window.mintAPI.menus.showMeetingMenu({
      ...meetingMenuArgs(
        meetingId,
        meeting.tags ?? [],
        library.tags,
        library.customSections,
        library.sectionAssignments
      ),
      ...(position && { position })
    })
    if (!action) return
    switch (action.type) {
      case 'open':
        selectMeeting(meetingId)
        break
      case 'rename':
        selectMeeting(meetingId)
        // The live view has its own title field; a pending request would fire after Stop.
        if (isRecording && meetingId === recordingMeetingId) {
          requestAnimationFrame(() => {
            const titleInput = document.querySelector<HTMLInputElement>(
              '.live-recording .meeting-title-input'
            )
            titleInput?.focus()
            titleInput?.select()
          })
        } else {
          setRenameRequest({ meetingId, nonce: ++renameNonceRef.current })
        }
        break
      case 'toggleTag':
        void library.toggleTag(meetingId, action.tagId)
        break
      case 'moveToSection':
        library.moveMeeting(meetingId, action.sectionId)
        break
      case 'export':
        window.mintAPI
          .exportMeeting({ meetingId, includeTranscript: true, format: action.format })
          .catch((error) => console.error('Failed to export meeting:', error))
        break
      case 'delete':
        if (isRecording && meetingId === recordingMeetingId) break
        void confirmAndDeleteMeeting(meetingId)
        break
    }
  }

  const deleteFolder = async (sectionId: string): Promise<void> => {
    const folderName =
      library.customSections.find((section) => section.id === sectionId)?.name ?? 'this folder'
    const confirmed = await window.mintAPI.confirm({
      message: `Delete “${folderName}”?`,
      detail: 'Only the folder is removed. Its meetings stay in your library.',
      confirmLabel: 'Delete Folder'
    })
    if (confirmed) library.deleteSection(sectionId)
  }

  // Re-subscribed every render so handlers always see current state.
  useEffect(() => {
    return window.mintAPI.menus.onCommand((command: MenuCommand) => {
      if (!onboardingComplete) return
      if (command === 'toggle-recording') toggleRecording()
      else if (command === 'find') {
        setView('meetings')
        requestAnimationFrame(() => searchInputRef.current?.focus())
      } else if (command === 'view-meetings') navigate('meetings')
      else if (command === 'view-ask') navigate('ask')
      else setSettingsOpen(true)
    })
  })

  useEffect(() => {
    if (view !== 'meetings' || !onboardingComplete || settingsOpen) return
    const onKeyDown = (event: KeyboardEvent): void => {
      const action = listKeyAction({
        key: event.key,
        metaKey: event.metaKey,
        ctrlKey: event.ctrlKey,
        altKey: event.altKey,
        targetIsEditable: isEditableTarget(event.target),
        targetInDetailPane: isInDetailPane(event.target),
        defaultPrevented: event.defaultPrevented
      })
      if (action === 'next' || action === 'previous') {
        const nextId = adjacentMeetingId(
          visibleIdsRef.current,
          selectedMeetingId,
          action === 'next' ? 1 : -1
        )
        if (!nextId) return
        event.preventDefault()
        selectMeeting(nextId)
        requestAnimationFrame(() =>
          document.querySelector('.meeting-card.selected')?.scrollIntoView({ block: 'nearest' })
        )
      } else if (action === 'delete') {
        if (
          quickAnswer ||
          !selectedMeetingId ||
          (isRecording && selectedMeetingId === recordingMeetingId)
        )
          return
        event.preventDefault()
        void confirmAndDeleteMeeting(selectedMeetingId)
      } else if (action === 'escape') {
        if (quickAnswer) setQuickAnswer(null)
        else if (searchQuery) setSearchQuery('')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  if (!onboardingComplete) {
    return <AudioSetup onComplete={handleOnboardingComplete} />
  }

  // The live view stays mounted while recording, so its transcript survives navigation.
  // A quick answer shows over it until dismissed or a row is selected.
  const showLive =
    view === 'meetings' && isRecording && selectedMeetingId === recordingMeetingId && !quickAnswer

  const renderDetailPane = (): React.JSX.Element => {
    if (quickAnswer) {
      return (
        <QuickAnswerPane
          chat={quickAnswer}
          onOpenMeeting={openMeetingFromAsk}
          onContinueInAsk={(chatId) => {
            setAskChatId(chatId)
            setView('ask')
          }}
          onDismiss={() => setQuickAnswer(null)}
        />
      )
    }
    if (selectedMeetingId) {
      return (
        <MeetingDetail
          key={selectedMeetingId}
          meetingId={selectedMeetingId}
          tags={library.meetings.find((meeting) => meeting.id === selectedMeetingId)?.tags ?? []}
          onToggleTag={(tagId) =>
            library
              .toggleTag(selectedMeetingId, tagId)
              .catch((error) => console.error('Failed to update tags:', error))
          }
          highlightQuery={highlightQuery}
          onRequestDelete={(meetingId) => void confirmAndDeleteMeeting(meetingId)}
          onChanged={() => void reload()}
          onContextMenu={(event) => {
            event.preventDefault()
            showMeetingMenu(selectedMeetingId).catch((error) =>
              console.error('Meeting menu failed:', error)
            )
          }}
          renameRequest={renameRequest}
          onRenameHandled={() => setRenameRequest(null)}
        />
      )
    }
    return <div className="detail-empty">No meeting selected</div>
  }

  return (
    <div
      className="app-layout"
      style={
        {
          '--sidebar-width': `${sidebarWidth}px`,
          '--list-width': `${listWidth}px`
        } as React.CSSProperties
      }
    >
      <div className="titlebar-drag" aria-hidden="true" />
      <PaneResizer
        label="Resize sidebar"
        className="pane-resizer-sidebar"
        width={sidebarWidth}
        limits={PANE_LIMITS.sidebar}
        onResize={setSidebarWidth}
      />
      {view === 'meetings' && (
        <PaneResizer
          label="Resize meeting list"
          className="pane-resizer-list"
          width={listWidth}
          limits={PANE_LIMITS.list}
          onResize={setListWidth}
        />
      )}
      <Sidebar
        view={view}
        sectionFilter={sectionFilter}
        library={library}
        isRecording={isRecording}
        recordingStartedAt={recordingStartedAt}
        onNavigate={navigate}
        settingsOpen={settingsOpen}
        onOpenSettings={() => setSettingsOpen(true)}
        onSelectSection={(sectionId) => {
          setSectionFilter(sectionId)
          setView('meetings')
        }}
        onDeleteSection={(sectionId) =>
          deleteFolder(sectionId).catch((error) => console.error('Delete folder failed:', error))
        }
        renamingSectionId={renamingSectionId}
        onRenamingChange={setRenamingSectionId}
      />
      <main
        className={`main-content ${view === 'meetings' ? 'three-pane' : ''}`}
        ref={mainRef}
        tabIndex={-1}
      >
        {view === 'meetings' && (
          <MeetingList
            library={library}
            sectionFilter={sectionFilter}
            selectedMeetingId={selectedMeetingId}
            recordingMeetingId={recordingMeetingId}
            isRecording={isRecording}
            searchQuery={searchQuery}
            onSearchQueryChange={setSearchQuery}
            onAsk={askAboutQuery}
            asking={asking}
            askError={askError}
            onSelectMeeting={selectMeeting}
            onMeetingContextMenu={(meetingId, position) =>
              showMeetingMenu(meetingId, position).catch((error) =>
                console.error('Meeting menu failed:', error)
              )
            }
            searchInputRef={searchInputRef}
            onVisibleIdsChange={(ids) => {
              visibleIdsRef.current = ids
            }}
          />
        )}
        {isRecording && recordingMeetingId && (
          <div className="live-recording-host" hidden={!showLive} tabIndex={-1}>
            <LiveRecording
              meetingId={recordingMeetingId}
              initialTitle={recordingTitle}
              onStop={stopRecording}
              isActive={showLive}
              onRenamed={() => void reload()}
            />
          </div>
        )}
        {view === 'meetings' && !showLive && (
          // Focusable so clicks inside it take focus from main and arrows scroll it.
          <div className="detail-pane" tabIndex={-1}>
            {renderDetailPane()}
          </div>
        )}
        {view === 'meetings' && !showLive && (
          <RecordPill
            isRecording={isRecording}
            recordingStartedAt={recordingStartedAt}
            canRecord={canRecord}
            startError={startError}
            onStart={toggleRecording}
            onStop={stopRecording}
            onShowLive={() => navigate('meetings')}
          />
        )}
        {view === 'ask' && (
          <AskPage
            initialChatId={askChatId}
            onActiveChatChange={setAskChatId}
            onOpenMeeting={openMeetingFromAsk}
          />
        )}
      </main>
      {settingsOpen && (
        <SettingsDialog onClose={() => setSettingsOpen(false)}>
          <Settings
            onRerunOnboarding={() => {
              localStorage.removeItem('onboardingComplete')
              setSettingsOpen(false)
              setOnboardingComplete(false)
            }}
            onResetApp={() => {
              localStorage.clear()
              onReset()
            }}
          />
        </SettingsDialog>
      )}
    </div>
  )
}

export default App
