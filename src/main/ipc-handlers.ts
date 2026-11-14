import {
  app,
  clipboard,
  ipcMain,
  BrowserWindow,
  dialog,
  Notification,
  Menu,
  shell,
  webContents
} from 'electron'
import { join } from 'node:path'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { buildExportMarkdown, markdownToHtml } from './services/export'
import { MeetingDetector, isZoomMeetingActive } from './services/meeting-detector'
import { AudioCaptureService } from './services/audio-capture'
import { AudioTeeService } from './services/audiotee'
import {
  CLIP_PEAK,
  LEVEL_INTERVAL_MS,
  createLevelThrottle,
  rmsFromInt16
} from '../shared/audio-level'
import { DeepgramService } from './services/deepgram'
import { complete, listModels as listAiModels } from './services/ai-client'
import {
  askBudgetFor,
  buildAskContext,
  buildAskPrompt,
  citedSources,
  renameChat,
  selectMeetings,
  upsertChat
} from './services/ask-meetings'
import { assertUsableNotes, buildNotesPrompt, cleanNotesMarkdown } from './services/notes-generator'
import { parseNotesMarkdown } from '../shared/notes-markdown'
import { BUILT_IN_TEMPLATES, DEFAULT_TEMPLATE_ID } from '../shared/note-templates'
import { LocalStorageService } from './services/local-storage'
import { WhisperModelManager, type ModelName } from './services/whisper-model-manager'
import { LocalWhisperService } from './services/local-whisper'
import { WhisperEngine } from './services/whisper-engine'
import type { TranscriptionService } from './services/transcription'
import { UpdateCheckerService, type UpdateStatus } from './services/update-checker'
import type { AskChat, AskSource, TranscriptionDegradedEvent } from '../shared/api-types'
import { z } from 'zod'
import { chatMenuTemplate, meetingMenuTemplate, popupForChoice } from './menus'
import {
  MeetingMenuArgsSchema,
  ChatMenuArgsSchema,
  MeetingIdSchema,
  StoragePathSchema,
  ShellPathSchema,
  ExternalUrlSchema,
  OllamaUrlSchema,
  WhisperModelSchema,
  RenameMeetingArgsSchema,
  RecordingStartArgsSchema,
  GenerateNotesArgsSchema,
  UserTemplatesSchema,
  AiConfigSchema,
  AskSendArgsSchema,
  ChatIdSchema,
  RenameChatArgsSchema,
  TagsArraySchema,
  SetMeetingTagsArgsSchema,
  SaveMyNotesArgsSchema,
  ExportMeetingArgsSchema,
  SearchQuerySchema,
  DetectorEnabledSchema,
  ConfirmDialogArgsSchema
} from './ipc-schemas'

export function registerIpcHandlers(mainWindow: BrowserWindow): {
  updateCheckerService: UpdateCheckerService
  meetingDetector: MeetingDetector
} {
  function broadcast(channel: string, payload: unknown): void {
    for (const wc of webContents.getAllWebContents()) {
      wc.send(channel, payload)
    }
  }

  const audioCaptureService = new AudioCaptureService()
  const audioTeeService = new AudioTeeService()
  let micTranscriptionService: TranscriptionService | null = null
  let systemTranscriptionService: TranscriptionService | null = null
  let sharedWhisperEngine: WhisperEngine | null = null
  let sharedWhisperEngineModel: ModelName | null = null
  const localStorageService = new LocalStorageService()
  const whisperModelManager = new WhisperModelManager(join(app.getPath('userData'), 'models'))

  const updateCheckerService = new UpdateCheckerService({
    currentVersion: app.getVersion(),
    isPackaged: app.isPackaged
  })

  updateCheckerService.onStatusChange((status) => {
    broadcast('updates:status', status)
  })

  async function ensureWhisperEngine(modelName: ModelName): Promise<WhisperEngine> {
    if (sharedWhisperEngine && sharedWhisperEngineModel === modelName) {
      return sharedWhisperEngine
    }
    if (sharedWhisperEngine) {
      await sharedWhisperEngine.unload()
    }
    const modelPath = whisperModelManager.getModelPath(modelName)
    const engine = new WhisperEngine(modelPath)
    await engine.load()
    sharedWhisperEngine = engine
    sharedWhisperEngineModel = modelName
    return engine
  }

  let currentMeetingId: string | null = null

  // --- Storage handlers ---

  ipcMain.handle('storage:getPath', () => localStorageService.getStoragePath())

  ipcMain.handle('storage:setPath', (_event, newPath: unknown) =>
    localStorageService.setStoragePath(StoragePathSchema.parse(newPath))
  )

  ipcMain.handle('storage:pickFolder', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory', 'createDirectory'],
      title: 'Choose meetings storage folder'
    })
    if (result.canceled || result.filePaths.length === 0) return null
    return result.filePaths[0]
  })

  ipcMain.handle('dialog:confirm', async (_event, args: unknown) => {
    const { message, detail, confirmLabel } = ConfirmDialogArgsSchema.parse(args)
    const { response } = await dialog.showMessageBox(mainWindow, {
      type: 'warning',
      buttons: [confirmLabel, 'Cancel'],
      defaultId: 1,
      cancelId: 1,
      message,
      detail
    })
    return response === 0
  })

  // --- Meeting data handlers ---

  ipcMain.handle('meetings:list', async () => localStorageService.listMeetings())

  ipcMain.handle('meetings:search', async (_event, query: unknown) =>
    localStorageService.searchMeetings(SearchQuerySchema.parse(query))
  )

  ipcMain.handle('meetings:get', async (_event, meetingId: unknown) =>
    localStorageService.getMeeting(MeetingIdSchema.parse(meetingId))
  )

  ipcMain.handle('meetings:delete', async (_event, meetingId: unknown) =>
    localStorageService.deleteMeeting(MeetingIdSchema.parse(meetingId))
  )

  ipcMain.handle('meetings:rename', async (_event, meetingId: unknown, newTitle: unknown) => {
    const [id, title] = RenameMeetingArgsSchema.parse([meetingId, newTitle])
    return localStorageService.renameMeeting(id, title)
  })

  ipcMain.handle('tags:get', async () => localStorageService.getTags())

  ipcMain.handle('tags:save', async (_event, tags: unknown) =>
    localStorageService.saveTags(TagsArraySchema.parse(tags))
  )

  ipcMain.handle('meetings:setTags', async (_event, meetingId: unknown, tagIds: unknown) => {
    const [id, ids] = SetMeetingTagsArgsSchema.parse([meetingId, tagIds])
    return localStorageService.setMeetingTags(id, ids)
  })

  ipcMain.handle('meetings:getNotes', async (_event, meetingId: unknown) =>
    localStorageService.getNote(MeetingIdSchema.parse(meetingId))
  )

  ipcMain.handle('meetings:getRawNotes', async (_event, meetingId: unknown) =>
    localStorageService.getRawNotes(MeetingIdSchema.parse(meetingId))
  )

  ipcMain.handle('meetings:getMyNotes', async (_event, meetingId: unknown) =>
    localStorageService.getMyNotes(MeetingIdSchema.parse(meetingId))
  )

  ipcMain.handle('meetings:saveMyNotes', async (_event, meetingId: unknown, text: unknown) => {
    const [id, notesText] = SaveMyNotesArgsSchema.parse([meetingId, text])
    return localStorageService.saveMyNotes(id, notesText)
  })

  ipcMain.handle('meetings:getTranscripts', async (_event, meetingId: unknown) =>
    localStorageService.getTranscripts(MeetingIdSchema.parse(meetingId))
  )

  ipcMain.handle('meetings:export', async (_event, rawArgs: unknown) => {
    const { meetingId, includeTranscript, format } = ExportMeetingArgsSchema.parse(rawArgs)
    const meeting = await localStorageService.getMeeting(meetingId)
    const markdown = buildExportMarkdown({
      title: meeting.title,
      startedAt: meeting.startedAt,
      myNotes: await localStorageService.getMyNotes(meetingId),
      notesMarkdown: await localStorageService.getRawNotes(meetingId),
      transcript: includeTranscript
        ? await localStorageService.getTranscripts(meetingId)
        : undefined
    })
    const html = markdownToHtml(markdown)
    if (format === 'clipboard') {
      clipboard.write({ text: markdown, html })
      return { saved: true }
    }
    const titleSlug =
      meeting.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'meeting'
    const extension = format === 'markdown' ? 'md' : 'pdf'
    const { canceled, filePath } = await dialog.showSaveDialog({
      defaultPath: `${titleSlug}.${extension}`,
      filters: [{ name: format === 'markdown' ? 'Markdown' : 'PDF', extensions: [extension] }]
    })
    if (canceled || !filePath) return { saved: false }
    if (format === 'markdown') {
      await writeFile(filePath, markdown, 'utf-8')
      return { saved: true, path: filePath }
    }
    const tempDir = await mkdtemp(join(app.getPath('temp'), 'mint-export-'))
    const tempHtmlPath = join(tempDir, 'export.html')
    const printWindow = new BrowserWindow({ show: false, webPreferences: { javascript: false } })
    try {
      const document = `<!doctype html><html><head><meta charset="utf-8"><style>body{font-family:-apple-system,sans-serif;line-height:1.5;margin:0}li:has(input){list-style:none}</style></head><body>${html}</body></html>`
      await writeFile(tempHtmlPath, document, 'utf-8')
      await printWindow.loadFile(tempHtmlPath)
      await writeFile(filePath, await printWindow.webContents.printToPDF({}))
      return { saved: true, path: filePath }
    } finally {
      printWindow.close()
      await rm(tempDir, { recursive: true, force: true })
    }
  })

  // --- Recording handlers ---

  ipcMain.handle('recording:start', async (_event, rawArgs: unknown) => {
    const args = RecordingStartArgsSchema.parse(rawArgs)
    try {
      const { title, userName } = args
      currentMeetingId = await localStorageService.createMeeting(title)

      const handleTranscript = async (result: {
        speaker: string | null
        content: string
        timestampStart: number
        timestampEnd: number
        isFinal: boolean
      }): Promise<void> => {
        broadcast('transcript:chunk', result)
        if (result.isFinal && currentMeetingId) {
          try {
            await localStorageService.insertTranscriptChunk(
              currentMeetingId,
              result.speaker,
              result.content,
              result.timestampStart,
              result.timestampEnd
            )
          } catch (insertError) {
            console.error('Failed to insert transcript chunk:', insertError)
          }
        }
      }

      const provider = args.transcriptionProvider ?? 'local'

      if (provider === 'local') {
        const modelName: ModelName = args.whisperModel ?? 'small.en'
        const status = await whisperModelManager.getModelStatus(modelName)
        if (status !== 'ready') {
          throw new Error(
            `Whisper model "${modelName}" is not downloaded. Download it in Settings first.`
          )
        }
        const engine = await ensureWhisperEngine(modelName)
        micTranscriptionService = new LocalWhisperService(engine)
        systemTranscriptionService = new LocalWhisperService(engine)
      } else {
        micTranscriptionService = new DeepgramService()
        systemTranscriptionService = new DeepgramService()
      }

      const deepgramApiKey = args.deepgramApiKey || process.env.DEEPGRAM_API_KEY || ''

      micTranscriptionService.onDegraded?.((event) => {
        broadcast('transcription:degraded', {
          ...event,
          source: 'mic'
        } satisfies TranscriptionDegradedEvent)
      })

      await micTranscriptionService.startStreaming({ deepgramApiKey }, userName, handleTranscript)
      console.log(
        `[MINT] Mic transcription started (provider: ${provider}, speaker: "${userName}")`
      )

      try {
        systemTranscriptionService.onDegraded?.((event) => {
          broadcast('transcription:degraded', {
            ...event,
            source: 'system'
          } satisfies TranscriptionDegradedEvent)
        })

        await systemTranscriptionService.startStreaming(
          { deepgramApiKey },
          'Meeting Users',
          handleTranscript
        )
        console.log(
          `[MINT] System audio transcription started (provider: ${provider}, speaker: "Meeting Users")`
        )

        audioTeeService.onDegraded((event) => {
          // Project audiotee process events onto the renderer's degraded
          // surface using the 'system' source. The audiotee terminal here
          // is distinct from the deepgram terminal — both stop system
          // audio, neither stops the meeting.
          if (event.kind === 'reconnecting') {
            broadcast('transcription:degraded', {
              kind: 'reconnecting',
              source: 'system',
              attempt: 1,
              nextDelayMs: 0
            } satisfies TranscriptionDegradedEvent)
          } else if (event.kind === 'recovered') {
            broadcast('transcription:degraded', {
              kind: 'recovered',
              source: 'system'
            } satisfies TranscriptionDegradedEvent)
          } else {
            broadcast('transcription:degraded', {
              kind: 'terminal',
              source: 'system',
              reason: event.reason
            } satisfies TranscriptionDegradedEvent)
          }
        })

        const throttleSystemLevel = createLevelThrottle(LEVEL_INTERVAL_MS)
        await audioTeeService.start((chunk) => {
          systemTranscriptionService?.sendAudio(chunk)
          throttleSystemLevel(() => {
            const { rms, peak } = rmsFromInt16(chunk)
            broadcast('audio:level', { source: 'system', rms, clipped: peak >= CLIP_PEAK })
          })
        })
      } catch (systemError) {
        console.warn('[MINT] System audio transcription unavailable:', systemError)
      }

      broadcast('recording:status', 'recording')
      const micDeviceId = args.micDeviceId || 'default'
      audioCaptureService.startCapture(mainWindow, { micDeviceId })
      return currentMeetingId
    } catch (startError) {
      console.error('Failed to start recording:', startError)
      currentMeetingId = null
      broadcast('recording:status', 'error')
      throw startError
    }
  })

  ipcMain.handle('recording:stop', async () => {
    audioCaptureService.stopCapture(mainWindow)
    audioTeeService.stop()
    micTranscriptionService?.stopStreaming()
    systemTranscriptionService?.stopStreaming()
    micTranscriptionService = null
    systemTranscriptionService = null

    if (!currentMeetingId) {
      broadcast('recording:status', 'stopped')
      return
    }

    const meetingId = currentMeetingId
    currentMeetingId = null

    localStorageService.clearTranscriptBuffer(meetingId)
    await localStorageService.updateMeetingStatus(meetingId, 'completed', new Date().toISOString())

    broadcast('recording:status', 'stopped')
  })

  ipcMain.handle('templates:list', async () => [
    ...BUILT_IN_TEMPLATES,
    ...(await localStorageService.getUserTemplates())
  ])

  ipcMain.handle('templates:save', async (_event, userTemplates: unknown) =>
    localStorageService.saveUserTemplates(UserTemplatesSchema.parse(userTemplates))
  )

  ipcMain.handle('ask:listChats', () => localStorageService.getChats())

  ipcMain.handle('ask:deleteChat', async (_event, rawChatId: unknown) => {
    const chatId = ChatIdSchema.parse(rawChatId)
    const chats = await localStorageService.getChats()
    await localStorageService.saveChats(chats.filter((chat) => chat.id !== chatId))
  })

  ipcMain.handle('ask:renameChat', async (_event, rawChatId: unknown, rawTitle: unknown) => {
    const [chatId, title] = RenameChatArgsSchema.parse([rawChatId, rawTitle])
    await localStorageService.saveChats(
      renameChat(await localStorageService.getChats(), chatId, title)
    )
  })

  ipcMain.handle('ask:send', async (_event, rawArgs: unknown): Promise<AskChat> => {
    const { chatId, question, ai } = AskSendArgsSchema.parse(rawArgs)
    const chats = await localStorageService.getChats()
    const existingChat = chatId ? chats.find((chat) => chat.id === chatId) : undefined
    if (chatId && !existingChat) throw new Error('That chat no longer exists. Start a new chat.')
    const chat: AskChat = existingChat
      ? { ...existingChat, messages: [...existingChat.messages] }
      : {
          id: `chat-${Date.now()}`,
          title: question.length > 60 ? `${question.slice(0, 59)}…` : question,
          createdAt: new Date().toISOString(),
          messages: []
        }

    const meetings = await localStorageService.listMeetings()
    let answer: string
    let sources: AskSource[] | undefined
    if (meetings.length === 0) {
      answer = 'You don’t have any meetings yet.'
    } else {
      const docs = await Promise.all(
        meetings.map(async (meeting) => ({
          id: meeting.id,
          title: meeting.title,
          startedAt: meeting.startedAt,
          notes: await localStorageService.getRawNotes(meeting.id),
          myNotes: await localStorageService.getMyNotes(meeting.id),
          transcript: await localStorageService.getFullTranscript(meeting.id)
        }))
      )
      const previousQuestion = chat.messages.filter((m) => m.role === 'user').at(-1)?.content ?? ''
      const selected = selectMeetings(`${question} ${previousQuestion}`, docs)
      const { context, included } = buildAskContext(selected, askBudgetFor(ai.provider))
      answer = await complete(ai, buildAskPrompt(question, context, chat.messages))
      sources = citedSources(answer, included)
    }

    chat.messages.push(
      { role: 'user', content: question },
      { role: 'assistant', content: answer, ...(sources && { sources }) }
    )
    const savedChats = upsertChat(await localStorageService.getChats(), chat, Boolean(existingChat))
    await localStorageService.saveChats(savedChats)
    return savedChats.find((saved) => saved.id === chat.id) ?? chat
  })

  ipcMain.handle('meetings:generateNotes', async (_event, rawArgs: unknown) => {
    const { meetingId, templateId, ai } = GenerateNotesArgsSchema.parse(rawArgs)

    try {
      await localStorageService.updateMeetingStatus(meetingId, 'processing')

      const fullTranscript = await localStorageService.getFullTranscript(meetingId)

      if (!fullTranscript.trim()) {
        await localStorageService.updateMeetingStatus(meetingId, 'completed')
        throw new Error('No transcript available to generate notes from.')
      }

      const meetingMeta = await localStorageService.getMeeting(meetingId)
      const allTemplates = [
        ...BUILT_IN_TEMPLATES,
        ...(await localStorageService.getUserTemplates())
      ]
      const template =
        allTemplates.find((candidate) => candidate.id === templateId) ??
        allTemplates.find((candidate) => candidate.id === DEFAULT_TEMPLATE_ID)!

      const prompt = buildNotesPrompt(template, {
        title: meetingMeta.title,
        startedAt: meetingMeta.startedAt,
        transcript: fullTranscript,
        userNotes: await localStorageService.getMyNotes(meetingId)
      })
      const notesMarkdown = cleanNotesMarkdown(await complete(ai, prompt))
      assertUsableNotes(notesMarkdown)

      await localStorageService.saveNotesMarkdown(meetingId, notesMarkdown)
      await localStorageService.setMeetingTemplate(meetingId, template.id)

      // Only recording:stop sets endedAt; stamping it here stretched meeting lengths.
      await localStorageService.updateMeetingStatus(meetingId, 'completed')

      return parseNotesMarkdown(notesMarkdown)
    } catch (error) {
      console.error('Failed to generate notes:', error)
      await localStorageService.updateMeetingStatus(meetingId, 'completed')
      throw error
    }
  })

  // --- Audio handlers ---

  ipcMain.on('audio:chunk:mic', (_event, chunk: Buffer) => {
    micTranscriptionService?.sendAudio(chunk)
  })

  ipcMain.handle('audio:getDevices', async () => {
    return []
  })

  ipcMain.handle('audio:setDevice', async () => {
    // Will be implemented in a future task
  })

  // --- AI handler ---

  ipcMain.handle('ai:listModels', async (_event, rawConfig: unknown) => {
    try {
      return await listAiModels(AiConfigSchema.parse(rawConfig))
    } catch (error) {
      console.error('[MINT] AI listModels error:', error)
      return null
    }
  })

  // --- Ollama handler ---

  ipcMain.handle('ollama:listModels', async (_event, url: unknown) => {
    try {
      const safeUrl = OllamaUrlSchema.parse(url)
      console.log('[MINT] Fetching Ollama models from:', safeUrl)
      const response = await fetch(`${safeUrl}/api/tags`)
      if (!response.ok) throw new Error('Failed to fetch')
      const data = await response.json()
      const models = (data.models || []).map((m: { name: string }) => m.name)
      console.log('[MINT] Ollama models:', models)
      return models
    } catch (error) {
      console.error('[MINT] Ollama fetch error:', error)
      return null
    }
  })

  // --- Whisper model handlers ---

  ipcMain.handle('whisper:listModels', async () => whisperModelManager.listModels())

  ipcMain.handle('whisper:getModelStatus', async (_event, name: unknown) =>
    whisperModelManager.getModelStatus(WhisperModelSchema.parse(name))
  )

  ipcMain.handle('whisper:downloadModel', async (_event, name: unknown) => {
    const modelName = WhisperModelSchema.parse(name)
    await whisperModelManager.downloadModel(modelName, (progress) => {
      broadcast('whisper:download:progress', progress)
    })
  })

  ipcMain.handle('whisper:deleteModel', async (_event, name: unknown) =>
    whisperModelManager.deleteModel(WhisperModelSchema.parse(name))
  )

  // --- Update checker handlers ---

  ipcMain.handle('updates:getStatus', (): UpdateStatus => updateCheckerService.getStatus())

  ipcMain.handle('updates:checkNow', async () => {
    await updateCheckerService.checkNow()
  })

  ipcMain.handle('updates:setAutoCheck', (_event, enabled: unknown) => {
    updateCheckerService.setAutoCheck(z.boolean().parse(enabled))
  })

  ipcMain.handle('updates:openExternal', async (_event, url: unknown) => {
    await shell.openExternal(ExternalUrlSchema.parse(url))
  })

  ipcMain.handle('app:getVersion', () => app.getVersion())

  // --- Menu handlers ---

  // Without a position the menu opens at the pointer, which is right for right-clicks.
  const popupOnMainWindow =
    (position?: { x: number; y: number }) =>
    (template: Parameters<typeof Menu.buildFromTemplate>[0], onClosed: () => void): void => {
      if (mainWindow.isDestroyed()) return onClosed()
      Menu.buildFromTemplate(template).popup({
        window: mainWindow,
        ...position,
        callback: onClosed
      })
    }

  ipcMain.handle('menu:meeting', (_event, args: unknown) => {
    const parsed = MeetingMenuArgsSchema.parse(args)
    return popupForChoice(popupOnMainWindow(parsed.position), (choose) =>
      meetingMenuTemplate(parsed, choose)
    )
  })

  ipcMain.handle('menu:chat', (_event, args: unknown) => {
    const { position } = ChatMenuArgsSchema.parse(args)
    return popupForChoice(popupOnMainWindow(position), chatMenuTemplate)
  })

  // --- Shell handlers ---

  ipcMain.handle('shell:openExternal', async (_event, url: unknown) => {
    await shell.openExternal(ExternalUrlSchema.parse(url))
  })

  ipcMain.handle('shell:openApp', async (_event, appPath: unknown) => {
    await shell.openPath(ShellPathSchema.parse(appPath))
  })

  // Held until clicked/closed so macOS click handlers aren't lost to garbage collection.
  let pendingZoomNotification: Notification | null = null
  const meetingDetector = new MeetingDetector({
    isMeetingActive: isZoomMeetingActive,
    isRecording: () => currentMeetingId !== null,
    onMeetingStarted: () => {
      if (mainWindow.isDestroyed()) return
      const notification = new Notification({
        title: 'Zoom meeting detected',
        body: 'Click to start recording with MINT.'
      })
      const release = (): void => {
        if (pendingZoomNotification === notification) pendingZoomNotification = null
      }
      notification.on('click', () => {
        release()
        if (mainWindow.isDestroyed()) return
        mainWindow.show()
        mainWindow.focus()
        mainWindow.webContents.send('detector:startRecording')
      })
      notification.on('close', release)
      pendingZoomNotification = notification
      notification.show()
    }
  })

  ipcMain.on('detector:setEnabled', (_event, enabled: unknown) => {
    const parsed = DetectorEnabledSchema.safeParse(enabled)
    if (parsed.success) meetingDetector.setEnabled(parsed.data)
  })

  return { updateCheckerService, meetingDetector }
}
