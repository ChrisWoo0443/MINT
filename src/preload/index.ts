import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import type {
  AiConfig,
  AudioLevel,
  MeetingMenuArgs,
  MenuPosition,
  MenuCommand,
  MintAPI,
  NoteTemplate,
  StartRecordingArgs,
  TranscriptChunk,
  TagDefinition,
  WhisperModelName,
  WhisperDownloadProgress,
  UpdateStatusPayload,
  TranscriptionDegradedEvent
} from '../shared/api-types'
import {
  CLIP_PEAK,
  LEVEL_INTERVAL_MS,
  createLevelThrottle,
  rmsFromFloat32
} from '../shared/audio-level'

const localAudioLevelListeners = new Set<(level: AudioLevel) => void>()

const mintAPI: MintAPI = {
  menus: {
    showMeetingMenu: (args: MeetingMenuArgs) => ipcRenderer.invoke('menu:meeting', args),
    showChatMenu: (args: { position?: MenuPosition }) => ipcRenderer.invoke('menu:chat', args),
    onCommand: (callback: (command: MenuCommand) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, command: MenuCommand): void => {
        callback(command)
      }
      ipcRenderer.on('menu:command', listener)
      return () => {
        ipcRenderer.removeListener('menu:command', listener)
      }
    }
  },

  startRecording: (args: StartRecordingArgs) => ipcRenderer.invoke('recording:start', args),
  stopRecording: () => ipcRenderer.invoke('recording:stop'),

  onAudioLevel: (callback: (level: AudioLevel) => void) => {
    const systemListener = (_event: Electron.IpcRendererEvent, level: AudioLevel): void => {
      callback(level)
    }
    localAudioLevelListeners.add(callback)
    ipcRenderer.on('audio:level', systemListener)
    return () => {
      localAudioLevelListeners.delete(callback)
      ipcRenderer.removeListener('audio:level', systemListener)
    }
  },

  onTranscriptChunk: (callback: (chunk: TranscriptChunk) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, chunk: TranscriptChunk): void => {
      callback(chunk)
    }
    ipcRenderer.on('transcript:chunk', listener)
    return () => {
      ipcRenderer.removeListener('transcript:chunk', listener)
    }
  },

  onRecordingStatus: (callback: (status: string) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, status: string): void => {
      callback(status)
    }
    ipcRenderer.on('recording:status', listener)
    return () => {
      ipcRenderer.removeListener('recording:status', listener)
    }
  },

  onTranscriptionDegraded: (callback: (event: TranscriptionDegradedEvent) => void) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      degraded: TranscriptionDegradedEvent
    ): void => {
      callback(degraded)
    }
    ipcRenderer.on('transcription:degraded', listener)
    return () => {
      ipcRenderer.removeListener('transcription:degraded', listener)
    }
  },

  getAudioDevices: () => ipcRenderer.invoke('audio:getDevices'),
  setAudioDevice: (deviceId: string) => ipcRenderer.invoke('audio:setDevice', deviceId),

  openExternal: (url: string) => ipcRenderer.invoke('shell:openExternal', url),
  openApp: (appPath: string) => ipcRenderer.invoke('shell:openApp', appPath),
  listOllamaModels: (url: string) => ipcRenderer.invoke('ollama:listModels', url),

  listMeetings: () => ipcRenderer.invoke('meetings:list'),
  searchMeetings: (query: string) => ipcRenderer.invoke('meetings:search', query),
  getMeeting: (meetingId: string) => ipcRenderer.invoke('meetings:get', meetingId),
  deleteMeeting: (meetingId: string) => ipcRenderer.invoke('meetings:delete', meetingId),
  renameMeeting: (meetingId: string, newTitle: string) =>
    ipcRenderer.invoke('meetings:rename', meetingId, newTitle),
  getMyNotes: (meetingId: string) => ipcRenderer.invoke('meetings:getMyNotes', meetingId),
  saveMyNotes: (meetingId: string, text: string) =>
    ipcRenderer.invoke('meetings:saveMyNotes', meetingId, text),
  exportMeeting: (args) => ipcRenderer.invoke('meetings:export', args),
  getMeetingNotes: (meetingId: string) => ipcRenderer.invoke('meetings:getNotes', meetingId),
  getRawNotes: (meetingId: string) => ipcRenderer.invoke('meetings:getRawNotes', meetingId),
  getMeetingTranscripts: (meetingId: string) =>
    ipcRenderer.invoke('meetings:getTranscripts', meetingId),
  getStoragePath: () => ipcRenderer.invoke('storage:getPath'),
  setStoragePath: (newPath: string) => ipcRenderer.invoke('storage:setPath', newPath),
  pickStorageFolder: () => ipcRenderer.invoke('storage:pickFolder'),
  confirm: (args: { message: string; detail: string; confirmLabel: string }) =>
    ipcRenderer.invoke('dialog:confirm', args),
  getTags: () => ipcRenderer.invoke('tags:get'),
  saveTags: (tags: TagDefinition[]) => ipcRenderer.invoke('tags:save', tags),
  setMeetingTags: (meetingId: string, tags: string[]) =>
    ipcRenderer.invoke('meetings:setTags', meetingId, tags),
  generateNotes: (args: { meetingId: string; templateId: string; ai: AiConfig }) =>
    ipcRenderer.invoke('meetings:generateNotes', args),
  listTemplates: () => ipcRenderer.invoke('templates:list'),
  saveTemplates: (userTemplates: NoteTemplate[]) =>
    ipcRenderer.invoke('templates:save', userTemplates),
  ask: {
    listChats: () => ipcRenderer.invoke('ask:listChats'),
    send: (args: { chatId?: string; question: string; ai: AiConfig }) =>
      ipcRenderer.invoke('ask:send', args),
    deleteChat: (chatId: string) => ipcRenderer.invoke('ask:deleteChat', chatId),
    renameChat: (chatId: string, title: string) =>
      ipcRenderer.invoke('ask:renameChat', chatId, title)
  },

  listModels: (config: AiConfig) => ipcRenderer.invoke('ai:listModels', config),

  whisper: {
    listModels: () => ipcRenderer.invoke('whisper:listModels'),
    getModelStatus: (name: WhisperModelName) =>
      ipcRenderer.invoke('whisper:getModelStatus', name),
    downloadModel: (name: WhisperModelName) =>
      ipcRenderer.invoke('whisper:downloadModel', name),
    deleteModel: (name: WhisperModelName) => ipcRenderer.invoke('whisper:deleteModel', name),
    onDownloadProgress: (callback: (progress: WhisperDownloadProgress) => void) => {
      const listener = (
        _event: Electron.IpcRendererEvent,
        progress: WhisperDownloadProgress
      ): void => {
        callback(progress)
      }
      ipcRenderer.on('whisper:download:progress', listener)
      return () => {
        ipcRenderer.removeListener('whisper:download:progress', listener)
      }
    }
  },

  getAppVersion: () => ipcRenderer.invoke('app:getVersion'),
  updates: {
    getStatus: () => ipcRenderer.invoke('updates:getStatus'),
    checkNow: () => ipcRenderer.invoke('updates:checkNow'),
    setAutoCheck: (enabled: boolean) => ipcRenderer.invoke('updates:setAutoCheck', enabled),
    openExternal: (url: string) => ipcRenderer.invoke('updates:openExternal', url),
    onStatus: (callback: (status: UpdateStatusPayload) => void) => {
      const listener = (_event: Electron.IpcRendererEvent, status: UpdateStatusPayload): void => {
        callback(status)
      }
      ipcRenderer.on('updates:status', listener)
      return () => {
        ipcRenderer.removeListener('updates:status', listener)
      }
    }
  },

  detector: {
    setEnabled: (enabled: boolean) => ipcRenderer.send('detector:setEnabled', enabled),
    onStartRecording: (callback: () => void) => {
      const listener = (): void => {
        callback()
      }
      ipcRenderer.on('detector:startRecording', listener)
      return () => {
        ipcRenderer.removeListener('detector:startRecording', listener)
      }
    }
  },

  showOverlay: () => ipcRenderer.send('overlay:show'),
  hideOverlay: () => ipcRenderer.send('overlay:hide'),
  destroyOverlay: () => ipcRenderer.send('overlay:destroy'),

  onWindowBlur: (callback: () => void) => {
    const listener = (): void => {
      callback()
    }
    ipcRenderer.on('window:blur', listener)
    return () => {
      ipcRenderer.removeListener('window:blur', listener)
    }
  },

  onWindowFocus: (callback: () => void) => {
    const listener = (): void => {
      callback()
    }
    ipcRenderer.on('window:focus', listener)
    return () => {
      ipcRenderer.removeListener('window:focus', listener)
    }
  }
}

// --- Audio capture (renderer-side for macOS BlackHole + microphone) ---

const TARGET_SAMPLE_RATE = 16000

let activeStreams: MediaStream[] = []
let activeAudioContext: AudioContext | null = null
let activeProcessors: ScriptProcessorNode[] = []

function convertFloat32ToLinear16(float32Samples: Float32Array): Buffer {
  const pcmBuffer = Buffer.alloc(float32Samples.length * 2)
  for (let i = 0; i < float32Samples.length; i++) {
    const clampedSample = Math.max(-1, Math.min(1, float32Samples[i]))
    const int16Value = clampedSample < 0 ? clampedSample * 0x8000 : clampedSample * 0x7fff
    pcmBuffer.writeInt16LE(Math.round(int16Value), i * 2)
  }
  return pcmBuffer
}

function downsampleBuffer(
  inputBuffer: Float32Array,
  inputSampleRate: number,
  outputSampleRate: number
): Float32Array {
  if (inputSampleRate === outputSampleRate) {
    return inputBuffer
  }
  const sampleRateRatio = inputSampleRate / outputSampleRate
  const outputLength = Math.round(inputBuffer.length / sampleRateRatio)
  const outputBuffer = new Float32Array(outputLength)
  for (let i = 0; i < outputLength; i++) {
    const sourceIndex = i * sampleRateRatio
    const lowerIndex = Math.floor(sourceIndex)
    const upperIndex = Math.min(lowerIndex + 1, inputBuffer.length - 1)
    const interpolationFactor = sourceIndex - lowerIndex
    outputBuffer[i] =
      inputBuffer[lowerIndex] * (1 - interpolationFactor) +
      inputBuffer[upperIndex] * interpolationFactor
  }
  return outputBuffer
}

function createAudioPipeline(
  source: MediaStreamAudioSourceNode,
  audioContext: AudioContext,
  ipcChannel: string
): ScriptProcessorNode {
  const nativeSampleRate = audioContext.sampleRate
  const processor = audioContext.createScriptProcessor(4096, 1, 1)
  const throttleLevel = createLevelThrottle(LEVEL_INTERVAL_MS)

  processor.onaudioprocess = (audioProcessingEvent: AudioProcessingEvent): void => {
    const inputChannelData = audioProcessingEvent.inputBuffer.getChannelData(0)
    const downsampledData = downsampleBuffer(inputChannelData, nativeSampleRate, TARGET_SAMPLE_RATE)
    const linear16Chunk = convertFloat32ToLinear16(downsampledData)
    ipcRenderer.send(ipcChannel, linear16Chunk)
    if (ipcChannel === 'audio:chunk:mic') {
      throttleLevel(() => {
        const { rms, peak } = rmsFromFloat32(inputChannelData)
        const level: AudioLevel = { source: 'mic', rms, clipped: peak >= CLIP_PEAK }
        for (const listener of localAudioLevelListeners) listener(level)
      })
    }
  }

  source.connect(processor)
  processor.connect(audioContext.destination)
  return processor
}

async function startAudioCapture(deviceConfig: { micDeviceId: string }): Promise<void> {
  try {
    activeAudioContext = new AudioContext()

    const micConstraints: MediaStreamConstraints = {
      audio:
        deviceConfig.micDeviceId && deviceConfig.micDeviceId !== 'default'
          ? { deviceId: { exact: deviceConfig.micDeviceId } }
          : true
    }
    const micStream = await navigator.mediaDevices.getUserMedia(micConstraints)
    activeStreams.push(micStream)
    const micSource = activeAudioContext.createMediaStreamSource(micStream)
    activeProcessors.push(createAudioPipeline(micSource, activeAudioContext, 'audio:chunk:mic'))
  } catch (captureError) {
    console.error('Failed to start audio capture:', captureError)
  }
}

function stopAudioCapture(): void {
  for (const processor of activeProcessors) {
    processor.disconnect()
    processor.onaudioprocess = null
  }
  activeProcessors = []

  if (activeAudioContext) {
    activeAudioContext.close().catch((closeError) => {
      console.error('Error closing AudioContext:', closeError)
    })
    activeAudioContext = null
  }

  for (const stream of activeStreams) {
    stream.getTracks().forEach((track) => track.stop())
  }
  activeStreams = []
}

ipcRenderer.on('audio:startCapture', (_event, deviceConfig: { micDeviceId: string }) => {
  startAudioCapture(deviceConfig)
})

ipcRenderer.on('audio:stopCapture', () => {
  stopAudioCapture()
})

// --- End audio capture ---

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('mintAPI', mintAPI)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.mintAPI = mintAPI
}
