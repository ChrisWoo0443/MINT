// The working app replica on the landing page. Without this script the replica shows one
// finished meeting, and its controls stay inert so nothing looks clickable that isn't.
;(() => {
  const appWindow = document.getElementById('app-window')
  if (!appWindow) return

  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  const allowsMotion = () => !reducedMotionQuery.matches

  document.querySelectorAll('[inert]').forEach((inertElement) => {
    inertElement.inert = false
  })

  const meetingsView = appWindow.querySelector('.meetings-view')
  const askPage = appWindow.querySelector('.ask-page')
  const detailPane = appWindow.querySelector('.detail-pane')
  const liveView = appWindow.querySelector('.live-recording')
  const liveStopButton = liveView.querySelector('[data-stop]')
  const pillDock = appWindow.querySelector('.record-pill-dock')
  const startButton = appWindow.querySelector('[data-start]')
  const recordingPill = appWindow.querySelector('.record-pill-recording')
  const showLiveButton = appWindow.querySelector('[data-show-live]')
  const navRecordingButton = appWindow.querySelector('.nav-recording')
  const navItems = appWindow.querySelectorAll('.nav-item')
  const meetingCards = appWindow.querySelectorAll('.meeting-card')
  const meetingArticles = appWindow.querySelectorAll('article.meeting-detail')
  const recordedCard = appWindow.querySelector('.meeting-card[data-meeting="recorded"]')
  const recordedCardMeta = recordedCard.querySelector('[data-recorded-meta]')
  const recordedArticle = appWindow.querySelector('article[data-meeting="recorded"]')
  const recordedNotes = recordedArticle.querySelector('[data-recorded-notes]')
  const recordedTranscript = recordedArticle.querySelector('[data-recorded-transcript]')
  const liveFeed = liveView.querySelector('[data-live-feed]')
  const listeningMessage = liveView.querySelector('[data-listening]')
  const liveNotes = liveView.querySelector('[data-live-notes]')
  const meterFills = liveView.querySelectorAll('[data-meter]')

  const recordingScript = [
    {
      delay: 1500,
      speaker: 'Meeting Users',
      text: 'Thanks for joining. Quick one today, just the launch checklist.'
    },
    { delay: 4000, speaker: 'You', text: 'Sounds good. Where are we on the help center articles?' },
    { delay: 5200, noteIndex: 0 },
    {
      delay: 7600,
      speaker: 'Meeting Users',
      text: 'Two of the five are done. The rest should be ready by Thursday.'
    },
    { delay: 10600, speaker: 'You', text: 'And the in-app announcement?' },
    { delay: 11600, noteIndex: 1 },
    {
      delay: 13400,
      speaker: 'Meeting Users',
      text: 'The copy is approved. Design wants one more look at the banner.'
    },
    { delay: 16400, speaker: 'Meeting Users', text: 'We’ll post it once the banner is final.' }
  ]

  const recordedNoteLines = [
    {
      text: 'Help center articles',
      details: ['Two of the five articles are done.', 'The remaining three are due Thursday.']
    },
    {
      text: 'Announcement banner',
      details: [
        'The copy is approved.',
        'Design will review the banner once more before it goes out.'
      ]
    }
  ]

  const generationDelay = 1400
  const typingInterval = 55

  let currentView = 'meetings'
  let selectedMeetingId = 'rollout'
  let isShowingLive = false
  // One recording at a time: every timer it starts lives here so Stop can clear them all.
  let recording = null
  const generationTimers = new Map()

  function createElement(tagName, className, text) {
    const element = document.createElement(tagName)
    if (className) element.className = className
    if (text !== undefined) element.textContent = text
    return element
  }

  function formatClock(totalSeconds) {
    const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, '0')
    const seconds = String(totalSeconds % 60).padStart(2, '0')
    return `${minutes}:${seconds}`
  }

  function formatMeetingLength(totalSeconds) {
    if (totalSeconds < 60) return `${totalSeconds} sec`
    return `${Math.round(totalSeconds / 60)} min`
  }

  function reveal(element) {
    element.hidden = false
    if (!allowsMotion()) return
    element.classList.remove('is-arriving')
    void element.offsetWidth
    element.classList.add('is-arriving')
  }

  function render() {
    meetingsView.hidden = currentView !== 'meetings'
    askPage.hidden = currentView !== 'ask'

    navItems.forEach((navItem) => {
      const isCurrent = navItem.dataset.view === currentView
      navItem.classList.toggle('active', isCurrent)
      if (isCurrent) navItem.setAttribute('aria-current', 'page')
      else navItem.removeAttribute('aria-current')
    })

    meetingCards.forEach((meetingCard) => {
      const isSelected = meetingCard.dataset.meeting === selectedMeetingId
      meetingCard.classList.toggle('selected', isSelected)
      const titleButton = meetingCard.querySelector('.meeting-card-title')
      if (isSelected) titleButton.setAttribute('aria-current', 'true')
      else titleButton.removeAttribute('aria-current')
    })

    meetingArticles.forEach((meetingArticle) => {
      meetingArticle.hidden = isShowingLive || meetingArticle.dataset.meeting !== selectedMeetingId
    })
    liveView.hidden = !isShowingLive

    const isRecording = recording !== null
    pillDock.hidden = isShowingLive
    startButton.hidden = isRecording
    recordingPill.hidden = !isRecording
    navRecordingButton.hidden = !isRecording
  }

  function selectMeeting(meetingId) {
    selectedMeetingId = meetingId
    isShowingLive = meetingId === 'recorded' && recording !== null
    currentView = 'meetings'
    detailPane.scrollTop = 0
    render()
  }

  function setTab(tabName) {
    detailPane.dataset.tab = tabName
    detailPane.querySelectorAll('.tab').forEach((tabButton) => {
      tabButton.setAttribute('aria-pressed', String(tabButton.dataset.tab === tabName))
    })
  }

  // ----- Generating notes (on demand, as in the app) -----

  function weaveRecordedDetails() {
    recordedNotes.querySelectorAll('.note-line').forEach((noteLine, lineIndex) => {
      if (noteLine.querySelector('.note-line-details')) return
      const scriptedLine = recordedNoteLines[lineIndex]
      const details = scriptedLine ? scriptedLine.details : ['Not discussed in the meeting']
      const detailsList = createElement('ul', 'note-line-details')
      detailsList.hidden = true
      details.forEach((detail) => detailsList.append(createElement('li', '', detail)))
      noteLine.append(detailsList)
    })
  }

  function generateNotes(meetingArticle) {
    const meetingId = meetingArticle.dataset.meeting
    if (generationTimers.has(meetingId)) return
    const generateButton = meetingArticle.querySelector('.generate-notes-button')
    const generatingStatus = meetingArticle.querySelector('.generating')
    const aiNotes = meetingArticle.querySelector('.ai-notes')
    const detailLists = () => meetingArticle.querySelectorAll('.note-line-details')

    detailLists().forEach((detailsList) => {
      detailsList.hidden = true
    })
    aiNotes.hidden = true
    generateButton.setAttribute('aria-disabled', 'true')
    generatingStatus.textContent = 'Generating notes…'

    const generationTimer = setTimeout(() => {
      generationTimers.delete(meetingId)
      if (meetingId === 'recorded') weaveRecordedDetails()
      detailLists().forEach(reveal)
      reveal(aiNotes)
      generatingStatus.textContent = ''
      generateButton.removeAttribute('aria-disabled')
      generateButton.textContent = 'Regenerate Notes'
    }, generationDelay)
    generationTimers.set(meetingId, generationTimer)
  }

  // ----- The scripted recording -----

  function schedule(callback, delay) {
    const timerId = setTimeout(() => {
      recording.timers.delete(timerId)
      callback()
    }, delay)
    recording.timers.add(timerId)
  }

  function elapsedSeconds() {
    return Math.floor((Date.now() - recording.startedAt.getTime()) / 1000)
  }

  function renderClock() {
    const clock = formatClock(elapsedSeconds())
    appWindow.querySelectorAll('[data-clock]').forEach((clockElement) => {
      clockElement.textContent = clock
    })
    showLiveButton.setAttribute('aria-label', `Recording ${clock}, return to live view`)
  }

  function setMeters(micLevel, systemLevel) {
    const levels = { mic: micLevel, system: systemLevel }
    meterFills.forEach((meterFill) => {
      meterFill.style.width = `${Math.round(levels[meterFill.dataset.meter] * 100)}%`
    })
  }

  function addTranscriptEntry(speaker, text) {
    listeningMessage.hidden = true
    const previousEntry = liveFeed.querySelector('.transcript-entry:last-of-type')
    const entry = createElement('div', 'transcript-entry')
    entry.dataset.speaker = speaker
    if (!previousEntry || previousEntry.dataset.speaker !== speaker) {
      entry.append(createElement('span', 'speaker-label', speaker))
    }
    entry.append(createElement('span', 'transcript-text', text))
    liveFeed.append(entry)
    if (allowsMotion()) {
      entry.classList.add('interim')
      reveal(entry)
      schedule(() => entry.classList.remove('interim'), 700)
    }

    const transcriptRow = createElement('div', 'transcript-row')
    transcriptRow.append(
      createElement('span', 'transcript-time', formatClock(elapsedSeconds())),
      createElement('span', 'transcript-speaker', speaker),
      createElement('span', 'transcript-content', text)
    )
    recordedTranscript.append(transcriptRow)
  }

  function typeNoteLine(lineIndex) {
    const fullText = recordedNoteLines[lineIndex].text
    const noteLine = createElement('li', 'note-line')
    const lineText = createElement('span', 'note-line-text')
    lineText.dataset.fullText = fullText
    noteLine.append(lineText)
    liveNotes.append(noteLine)

    if (!allowsMotion()) {
      lineText.textContent = fullText
      return
    }
    const caret = createElement('span', 'typing-caret')
    caret.setAttribute('aria-hidden', 'true')
    noteLine.append(caret)
    let typedLength = 0
    const typeNextCharacter = () => {
      typedLength += 1
      lineText.textContent = fullText.slice(0, typedLength)
      if (typedLength < fullText.length) schedule(typeNextCharacter, typingInterval)
      else caret.remove()
    }
    schedule(typeNextCharacter, typingInterval)
  }

  function resetRecordedMeeting() {
    clearTimeout(generationTimers.get('recorded'))
    generationTimers.delete('recorded')
    liveFeed.querySelectorAll('.transcript-entry').forEach((entry) => entry.remove())
    listeningMessage.hidden = false
    liveNotes.replaceChildren()
    recordedNotes.replaceChildren()
    recordedTranscript.replaceChildren()
    recordedArticle.querySelector('.ai-notes').hidden = true
    recordedArticle.querySelector('.generating').textContent = ''
    const generateButton = recordedArticle.querySelector('.generate-notes-button')
    generateButton.removeAttribute('aria-disabled')
    generateButton.textContent = 'Generate Notes'
  }

  function startRecording() {
    if (recording) return
    resetRecordedMeeting()

    const startedAt = new Date()
    appWindow.querySelectorAll('[data-recorded-title]').forEach((titleElement) => {
      titleElement.textContent = `Meeting — ${startedAt.toLocaleString()}`
    })
    recordedArticle.querySelector('[data-recorded-date]').textContent = startedAt.toLocaleString()
    const liveDot = createElement('span', 'live-dot')
    liveDot.setAttribute('aria-hidden', 'true')
    recordedCardMeta.replaceChildren(liveDot, createElement('span', '', 'Recording'))
    recordedCard.hidden = false

    recording = { startedAt, timers: new Set(), clockTimer: 0, meterTimer: 0 }
    recording.clockTimer = setInterval(renderClock, 1000)
    renderClock()
    setMeters(0.35, 0.45)
    if (allowsMotion()) {
      recording.meterTimer = setInterval(() => {
        setMeters(0.1 + Math.random() * 0.45, 0.15 + Math.random() * 0.6)
      }, 160)
    }
    recordingScript.forEach((step) => {
      schedule(() => {
        if (step.speaker) addTranscriptEntry(step.speaker, step.text)
        else typeNoteLine(step.noteIndex)
      }, step.delay)
    })

    selectMeeting('recorded')
    liveStopButton.focus()
  }

  function stopRecording() {
    if (!recording) return
    const durationSeconds = elapsedSeconds()
    const startTime = recording.startedAt.toLocaleTimeString(undefined, {
      hour: 'numeric',
      minute: '2-digit'
    })
    recording.timers.forEach((timerId) => clearTimeout(timerId))
    clearInterval(recording.clockTimer)
    clearInterval(recording.meterTimer)
    recording = null

    liveNotes.querySelectorAll('.typing-caret').forEach((caret) => caret.remove())
    liveFeed.querySelectorAll('.interim').forEach((entry) => entry.classList.remove('interim'))
    liveNotes.querySelectorAll('.note-line-text').forEach((typedText) => {
      // A line still being typed when Stop is pressed is kept whole, not cut off.
      typedText.textContent = typedText.dataset.fullText
      const noteLine = createElement('li', 'note-line')
      noteLine.append(createElement('span', 'note-line-text', typedText.textContent))
      recordedNotes.append(noteLine)
    })
    recordedCardMeta.replaceChildren(
      createElement('span', '', `${startTime} · ${formatMeetingLength(durationSeconds)}`)
    )

    selectMeeting('recorded')
    recordedArticle.querySelector('.generate-notes-button').focus()
  }

  // ----- Events -----

  appWindow.addEventListener('click', (event) => {
    const target = event.target
    const navItem = target.closest('.nav-item')
    const meetingCard = target.closest('.meeting-card')
    const tabButton = target.closest('.tab')
    const generateButton = target.closest('.generate-notes-button')
    const sourceButton = target.closest('[data-open-meeting]')
    const chatButton = target.closest('.ask-chat-title')

    if (navItem) {
      currentView = navItem.dataset.view
      render()
    } else if (meetingCard) {
      selectMeeting(meetingCard.dataset.meeting)
    } else if (tabButton) {
      setTab(tabButton.dataset.tab)
    } else if (generateButton) {
      generateNotes(generateButton.closest('article'))
    } else if (sourceButton) {
      selectMeeting(sourceButton.dataset.openMeeting)
      appWindow.querySelector(`article[data-meeting="${selectedMeetingId}"] .detail-title`).focus()
    } else if (chatButton) {
      appWindow.querySelectorAll('.ask-chat-title').forEach((otherChatButton) => {
        if (otherChatButton === chatButton) otherChatButton.setAttribute('aria-current', 'true')
        else otherChatButton.removeAttribute('aria-current')
      })
      appWindow.querySelectorAll('[data-conversation]').forEach((conversation) => {
        conversation.hidden = conversation.dataset.conversation !== chatButton.dataset.chat
      })
    } else if (target.closest('[data-start]')) {
      startRecording()
    } else if (target.closest('[data-stop]')) {
      stopRecording()
    } else if (target.closest('[data-show-live]')) {
      selectMeeting('recorded')
      liveStopButton.focus()
    } else if (target.closest('.nav-recording')) {
      selectMeeting('recorded')
    }
  })

  // ----- The window's own Light / Dark switch; the page itself follows the system -----

  const darkSchemeQuery = window.matchMedia('(prefers-color-scheme: dark)')
  const themeButtons = document.querySelectorAll('[data-theme-choice]')
  const syncThemeButtons = () => {
    const shownTheme = appWindow.dataset.theme || (darkSchemeQuery.matches ? 'dark' : 'light')
    themeButtons.forEach((themeButton) => {
      themeButton.setAttribute(
        'aria-pressed',
        String(themeButton.dataset.themeChoice === shownTheme)
      )
    })
  }
  themeButtons.forEach((themeButton) => {
    themeButton.addEventListener('click', () => {
      appWindow.dataset.theme = themeButton.dataset.themeChoice
      syncThemeButtons()
    })
  })
  darkSchemeQuery.addEventListener('change', syncThemeButtons)
  syncThemeButtons()

  // ----- The storage folder specimen -----

  const fileButtons = document.querySelectorAll('.file-button')
  fileButtons.forEach((fileButton) => {
    fileButton.addEventListener('click', () => {
      fileButtons.forEach((otherFileButton) => {
        otherFileButton.setAttribute('aria-pressed', String(otherFileButton === fileButton))
      })
      document.querySelectorAll('[data-file-view]').forEach((fileView) => {
        fileView.hidden = fileView.dataset.fileView !== fileButton.dataset.file
      })
    })
  })

  render()
})()
