// Shared API type definitions for the IPC surface exposed by the preload
// script (`mintAPI`). These types are consumed by the preload runtime
// (`src/preload/index.ts`), the preload ambient declarations
// (`src/preload/index.d.ts`), and the renderer global Window augmentation
// (`src/renderer/src/types/global.d.ts`). Keep this file as the single
// source of truth — do not redefine these shapes elsewhere.

export interface TranscriptChunk {
  speaker: string | null
  content: string
  timestampStart: number
  timestampEnd: number
  isFinal: boolean
}

export interface StartRecordingArgs {
  title: string
  userName: string
  micDeviceId?: string
  deepgramApiKey?: string
  transcriptionProvider?: 'local' | 'deepgram'
  whisperModel?: 'tiny.en' | 'base.en' | 'small.en' | 'medium.en'
}

export type AiProvider = 'openai' | 'anthropic' | 'gemini' | 'ollama' | 'custom'

export interface AiConfig {
  provider: AiProvider
  apiKey?: string
  model?: string
  baseUrl?: string
}

export interface MeetingMetadata {
  id: string
  title: string
  status: string
  startedAt: string
  endedAt: string | null
  tags?: string[]
  templateId?: string
}

export type SectionFormat = 'paragraph' | 'bullets' | 'tasks'

export interface TemplateSection {
  title: string
  format: SectionFormat
  description: string
}

export interface AskSource {
  meetingId: string
  title: string
  startedAt: string
  /** The [n] the answer used for this meeting. Missing on older chats and uncited fallbacks. */
  citation?: number
}

export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
  sources?: AskSource[]
}

export interface AskChat {
  id: string
  title: string
  createdAt: string
  messages: ChatMessage[]
}

export interface NoteTemplate {
  id: string
  name: string
  instructions: string
  sections: TemplateSection[]
  builtIn?: boolean
}

export interface NoteSection {
  title: string
  format: SectionFormat
  items: string[]
}

export interface NoteData {
  sections: NoteSection[]
}

export interface TranscriptEntryData {
  speaker: string | null
  content: string
  timestampStart: number
  timestampEnd: number
}

export interface ExportMeetingArgs {
  meetingId: string
  includeTranscript: boolean
  format: 'clipboard' | 'markdown' | 'pdf'
}

export interface TagDefinition {
  id: string
  name: string
  color: string
}

export type WhisperModelName = 'tiny.en' | 'base.en' | 'small.en' | 'medium.en'
export type WhisperModelStatus = 'not-downloaded' | 'downloading' | 'ready'

export interface WhisperModelInfo {
  name: WhisperModelName
  sizeMB: number
  downloaded: boolean
  path: string
}

export interface WhisperDownloadProgress {
  name: WhisperModelName
  bytesDownloaded: number
  bytesTotal: number
}

export interface UpdateInfoPayload {
  version: string
  releaseUrl: string
}

export type UpdateStatusPayload =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'up-to-date'; checkedAt: number }
  | { kind: 'available'; info: UpdateInfoPayload; checkedAt: number }
  | { kind: 'error'; message: string; checkedAt: number }
  | { kind: 'disabled' }

export type TranscriptionDegradedSource = 'mic' | 'system'

export type TranscriptionDegradedEvent =
  | {
      kind: 'reconnecting'
      source: TranscriptionDegradedSource
      attempt: number
      nextDelayMs: number
    }
  | { kind: 'recovered'; source: TranscriptionDegradedSource }
  | {
      kind: 'dropped'
      source: TranscriptionDegradedSource
      droppedBytes: number
      reason: string
    }
  | { kind: 'terminal'; source: TranscriptionDegradedSource; reason: string }

export interface AudioLevel {
  source: 'mic' | 'system'
  rms: number
  clipped: boolean
}

export type MenuCommand =
  | 'toggle-recording'
  | 'find'
  | 'view-meetings'
  | 'view-ask'
  | 'view-settings'
export interface MenuChoiceItem {
  id: string
  name: string
  selected: boolean
}
export interface MenuPosition {
  x: number
  y: number
}
export interface MeetingMenuArgs {
  meetingId: string
  tags: MenuChoiceItem[]
  sections: MenuChoiceItem[]
  position?: MenuPosition
}
export type ChatMenuAction = 'rename' | 'delete'
export type MeetingMenuAction =
  | { type: 'open' }
  | { type: 'rename' }
  | { type: 'delete' }
  | { type: 'toggleTag'; tagId: string }
  | { type: 'moveToSection'; sectionId: string | null }
  | { type: 'export'; format: 'clipboard' | 'markdown' | 'pdf' }

export interface MintAPI {
  menus: {
    showMeetingMenu: (args: MeetingMenuArgs) => Promise<MeetingMenuAction | null>
    showChatMenu: (args: { position?: MenuPosition }) => Promise<ChatMenuAction | null>
    onCommand: (callback: (command: MenuCommand) => void) => () => void
  }
  startRecording: (args: StartRecordingArgs) => Promise<string>
  getMyNotes: (meetingId: string) => Promise<string>
  saveMyNotes: (meetingId: string, text: string) => Promise<void>
  exportMeeting: (args: ExportMeetingArgs) => Promise<{ saved: boolean; path?: string }>
  stopRecording: () => Promise<void>
  onTranscriptChunk: (callback: (chunk: TranscriptChunk) => void) => () => void
  onAudioLevel: (callback: (level: AudioLevel) => void) => () => void
  onRecordingStatus: (callback: (status: string) => void) => () => void
  onTranscriptionDegraded: (callback: (event: TranscriptionDegradedEvent) => void) => () => void
  getAudioDevices: () => Promise<MediaDeviceInfo[]>
  setAudioDevice: (deviceId: string) => Promise<void>
  openExternal: (url: string) => Promise<void>
  openApp: (appPath: string) => Promise<string>
  listOllamaModels: (url: string) => Promise<string[] | null>
  listModels: (config: AiConfig) => Promise<string[] | null>
  listMeetings: () => Promise<MeetingMetadata[]>
  searchMeetings: (query: string) => Promise<MeetingMetadata[]>
  getMeeting: (meetingId: string) => Promise<MeetingMetadata>
  deleteMeeting: (meetingId: string) => Promise<void>
  renameMeeting: (meetingId: string, newTitle: string) => Promise<void>
  getMeetingNotes: (meetingId: string) => Promise<NoteData | null>
  getRawNotes: (meetingId: string) => Promise<string>
  getMeetingTranscripts: (meetingId: string) => Promise<TranscriptEntryData[]>
  getStoragePath: () => Promise<string>
  setStoragePath: (newPath: string) => Promise<void>
  pickStorageFolder: () => Promise<string | null>
  confirm: (args: { message: string; detail: string; confirmLabel: string }) => Promise<boolean>
  getTags: () => Promise<TagDefinition[]>
  saveTags: (tags: TagDefinition[]) => Promise<void>
  setMeetingTags: (meetingId: string, tags: string[]) => Promise<void>
  generateNotes: (args: {
    meetingId: string
    templateId: string
    ai: AiConfig
  }) => Promise<NoteData>
  listTemplates: () => Promise<NoteTemplate[]>
  saveTemplates: (userTemplates: NoteTemplate[]) => Promise<void>
  ask: {
    listChats: () => Promise<AskChat[]>
    send: (args: { chatId?: string; question: string; ai: AiConfig }) => Promise<AskChat>
    deleteChat: (chatId: string) => Promise<void>
    renameChat: (chatId: string, title: string) => Promise<void>
  }
  whisper: {
    listModels: () => Promise<WhisperModelInfo[]>
    getModelStatus: (name: WhisperModelName) => Promise<WhisperModelStatus>
    downloadModel: (name: WhisperModelName) => Promise<void>
    deleteModel: (name: WhisperModelName) => Promise<void>
    onDownloadProgress: (
      callback: (progress: WhisperDownloadProgress) => void
    ) => () => void
  }
  getAppVersion: () => Promise<string>
  updates: {
    getStatus: () => Promise<UpdateStatusPayload>
    checkNow: () => Promise<void>
    setAutoCheck: (enabled: boolean) => Promise<void>
    openExternal: (url: string) => Promise<void>
    onStatus: (callback: (status: UpdateStatusPayload) => void) => () => void
  }
  detector: {
    setEnabled: (enabled: boolean) => void
    onStartRecording: (callback: () => void) => () => void
  }
  showOverlay: () => void
  hideOverlay: () => void
  destroyOverlay: () => void
  onWindowBlur: (callback: () => void) => () => void
  onWindowFocus: (callback: () => void) => () => void
}
