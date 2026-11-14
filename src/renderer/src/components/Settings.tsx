import { useCallback, useEffect, useState } from 'react'
import type { AiProvider } from '../../../shared/api-types'
import { getAiConfig, listingRequirements, modelToPersist } from '../lib/ai-config'
import { TemplateEditor } from './TemplateEditor'

const PROVIDER_OPTIONS: { value: AiProvider; label: string }[] = [
  { value: 'openai', label: 'OpenAI' },
  { value: 'anthropic', label: 'Anthropic' },
  { value: 'gemini', label: 'Google Gemini' },
  { value: 'ollama', label: 'Ollama (Local)' },
  { value: 'custom', label: 'Custom (OpenAI-compatible)' }
]

const PROVIDER_FIELD_KEYS = [
  'openaiApiKey',
  'openaiModel',
  'anthropicApiKey',
  'anthropicModel',
  'geminiApiKey',
  'geminiModel',
  'ollamaUrl',
  'ollamaModel',
  'customBaseUrl',
  'customApiKey',
  'customModel'
]

interface TagDefinition {
  id: string
  name: string
  color: string
}

interface SettingsProps {
  onRerunOnboarding: () => void
  onResetApp: () => void
}

type WhisperModelName = 'tiny.en' | 'base.en' | 'small.en' | 'medium.en'
type WhisperModelStatus = 'not-downloaded' | 'downloading' | 'ready'

type UpdateInfoPayload = {
  version: string
  releaseUrl: string
}

type UpdateStatusPayload =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'up-to-date'; checkedAt: number }
  | { kind: 'available'; info: UpdateInfoPayload; checkedAt: number }
  | { kind: 'error'; message: string; checkedAt: number }
  | { kind: 'disabled' }

const SETTINGS_SECTIONS = [
  { id: 'profile', label: 'Profile' },
  { id: 'audio', label: 'Audio' },
  { id: 'transcription', label: 'Transcription' },
  { id: 'ai', label: 'AI Provider' },
  { id: 'templates', label: 'Note Templates' },
  { id: 'tags', label: 'Tags' },
  { id: 'storage', label: 'Storage' },
  { id: 'detection', label: 'Meeting detection' },
  { id: 'updates', label: 'Updates' },
  { id: 'reset', label: 'Reset' }
] as const

type SettingsSectionId = (typeof SETTINGS_SECTIONS)[number]['id']

export function Settings({ onRerunOnboarding, onResetApp }: SettingsProps): React.JSX.Element {
  const [activeSection, setActiveSection] = useState<SettingsSectionId>('profile')
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([])
  const [selectedDevice, setSelectedDevice] = useState<string>(
    () => localStorage.getItem('micDeviceId') || ''
  )
  const [displayName, setDisplayName] = useState(() => localStorage.getItem('displayName') || '')
  const [storagePath, setStoragePath] = useState('')
  const [deepgramKey, setDeepgramKey] = useState(() => localStorage.getItem('deepgramApiKey') || '')
  const [transcriptionProvider, setTranscriptionProvider] = useState<'local' | 'deepgram'>(
    () => (localStorage.getItem('transcriptionProvider') as 'local' | 'deepgram') || 'local'
  )
  const [whisperModel, setWhisperModel] = useState<WhisperModelName>(
    () => (localStorage.getItem('whisperModel') as WhisperModelName) || 'small.en'
  )
  const [whisperStatus, setWhisperStatus] = useState<WhisperModelStatus>('not-downloaded')
  const [whisperDownloadPct, setWhisperDownloadPct] = useState<number | null>(null)
  const [whisperError, setWhisperError] = useState<string | null>(null)
  const [notesProvider, setNotesProvider] = useState<AiProvider>(
    () => (localStorage.getItem('notesProvider') as AiProvider) || 'openai'
  )
  const [providerFields, setProviderFields] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      PROVIDER_FIELD_KEYS.map((key) => [
        key,
        localStorage.getItem(key) ||
          (key === 'openaiModel' ? 'gpt-4o' : key === 'ollamaUrl' ? 'http://localhost:11434' : '')
      ])
    )
  )
  const [availableModels, setAvailableModels] = useState<string[]>([])
  const [modelStatus, setModelStatus] = useState<'idle' | 'loading' | 'error'>('idle')
  const [tags, setTags] = useState<TagDefinition[]>([])
  const [updateStatus, setUpdateStatus] = useState<UpdateStatusPayload>({ kind: 'idle' })
  const [detectZoomMeetings, setDetectZoomMeetings] = useState<boolean>(
    () => localStorage.getItem('detectZoomMeetings') !== 'false'
  )
  const [autoCheckUpdates, setAutoCheckUpdates] = useState<boolean>(
    () => localStorage.getItem('autoCheckUpdates') !== 'false'
  )
  const [appVersion, setAppVersion] = useState<string>('')

  const loadDevices = useCallback(async (): Promise<void> => {
    const devices = await navigator.mediaDevices.enumerateDevices()
    const audioInputs = devices.filter((d) => d.kind === 'audioinput')
    setAudioDevices(audioInputs)
    if (audioInputs.length > 0 && !selectedDevice) {
      setSelectedDevice(audioInputs[0].deviceId)
    }
  }, [selectedDevice])

  useEffect(() => {
    loadDevices()
    window.mintAPI.getStoragePath().then(setStoragePath)
    window.mintAPI.getTags().then(setTags)
  }, [loadDevices])

  const updateProviderField = (key: string, value: string): void => {
    setProviderFields((current) => ({ ...current, [key]: value }))
    localStorage.setItem(key, value)
  }

  const activeApiKey = providerFields[`${notesProvider}ApiKey`] ?? ''
  const activeBaseUrl =
    notesProvider === 'ollama'
      ? providerFields.ollamaUrl
      : notesProvider === 'custom'
        ? providerFields.customBaseUrl
        : ''
  const { key: needsKey, url: needsUrl } = listingRequirements(notesProvider)

  useEffect(() => {
    if ((needsKey && !activeApiKey) || (needsUrl && !activeBaseUrl)) {
      setAvailableModels([])
      setModelStatus('idle')
      return
    }
    let cancelled = false
    // Debounce key and URL changes so we don't fire a request on every keystroke.
    const handle = window.setTimeout(async () => {
      setModelStatus('loading')
      const models =
        notesProvider === 'ollama'
          ? await window.mintAPI.listOllamaModels(activeBaseUrl)
          : await window.mintAPI.listModels(getAiConfig())
      if (cancelled) return
      setAvailableModels(models ?? [])
      const modelKey = `${notesProvider}Model`
      const firstModel = modelToPersist(
        notesProvider,
        localStorage.getItem(modelKey) || '',
        models ?? []
      )
      if (firstModel) updateProviderField(modelKey, firstModel)
      setModelStatus(models === null ? 'error' : 'idle')
    }, 600)
    return () => {
      cancelled = true
      window.clearTimeout(handle)
    }
  }, [notesProvider, activeApiKey, activeBaseUrl, needsKey, needsUrl])

  useEffect(() => {
    window.mintAPI.whisper.getModelStatus(whisperModel).then(setWhisperStatus)
  }, [whisperModel])

  useEffect(() => {
    const unsubscribe = window.mintAPI.whisper.onDownloadProgress((progress) => {
      if (progress.name !== whisperModel) return
      if (progress.bytesTotal > 0) {
        setWhisperDownloadPct(Math.round((progress.bytesDownloaded / progress.bytesTotal) * 100))
      }
    })
    return unsubscribe
  }, [whisperModel])

  useEffect(() => {
    window.mintAPI.getAppVersion().then(setAppVersion)
  }, [])

  useEffect(() => {
    window.mintAPI.updates.getStatus().then(setUpdateStatus)
    const unsubscribe = window.mintAPI.updates.onStatus(setUpdateStatus)
    return unsubscribe
  }, [])

  useEffect(() => {
    window.mintAPI.updates.setAutoCheck(autoCheckUpdates)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleDeviceChange = async (deviceId: string): Promise<void> => {
    setSelectedDevice(deviceId)
    localStorage.setItem('micDeviceId', deviceId)
    await window.mintAPI.setAudioDevice(deviceId)
  }

  const handleNameChange = (name: string): void => {
    setDisplayName(name)
    localStorage.setItem('displayName', name)
  }

  const handlePickFolder = async (): Promise<void> => {
    const picked = await window.mintAPI.pickStorageFolder()
    if (picked) {
      setStoragePath(picked)
      await window.mintAPI.setStoragePath(picked)
    }
  }

  const handleTagRename = async (tagId: string, newName: string): Promise<void> => {
    const updatedTags = tags.map((t) => (t.id === tagId ? { ...t, name: newName } : t))
    setTags(updatedTags)
    await window.mintAPI.saveTags(updatedTags)
  }

  const handleDownloadWhisperModel = async (): Promise<void> => {
    setWhisperStatus('downloading')
    setWhisperDownloadPct(0)
    setWhisperError(null)
    try {
      await window.mintAPI.whisper.downloadModel(whisperModel)
      setWhisperStatus('ready')
    } catch (error) {
      console.error('[MINT] Whisper download failed:', error)
      setWhisperStatus('not-downloaded')
      setWhisperError('Unable to download the model. Check your connection and try again.')
    } finally {
      setWhisperDownloadPct(null)
    }
  }

  const handleCheckForUpdates = async (): Promise<void> => {
    await window.mintAPI.updates.checkNow()
  }

  const handleToggleDetectZoom = (enabled: boolean): void => {
    setDetectZoomMeetings(enabled)
    localStorage.setItem('detectZoomMeetings', enabled ? 'true' : 'false')
    window.mintAPI.detector.setEnabled(enabled)
  }

  const handleToggleAutoCheck = async (enabled: boolean): Promise<void> => {
    setAutoCheckUpdates(enabled)
    localStorage.setItem('autoCheckUpdates', enabled ? 'true' : 'false')
    await window.mintAPI.updates.setAutoCheck(enabled)
  }

  const handleViewOnGitHub = async (): Promise<void> => {
    if (updateStatus.kind === 'available') {
      await window.mintAPI.updates.openExternal(updateStatus.info.releaseUrl)
    }
  }

  const formatRelativeTime = (timestamp: number): string => {
    const diffSec = Math.floor((Date.now() - timestamp) / 1000)
    if (diffSec < 60) return 'just now'
    const diffMin = Math.floor(diffSec / 60)
    if (diffMin < 60) return `${diffMin} minute${diffMin === 1 ? '' : 's'} ago`
    const diffHour = Math.floor(diffMin / 60)
    if (diffHour < 24) return `${diffHour} hour${diffHour === 1 ? '' : 's'} ago`
    const diffDay = Math.floor(diffHour / 24)
    return `${diffDay} day${diffDay === 1 ? '' : 's'} ago`
  }

  const isCheckingNow = updateStatus.kind === 'checking'
  const isUpdatesDisabled = updateStatus.kind === 'disabled'

  return (
    <div className="settings">
      <nav className="settings-nav" aria-label="Settings sections">
        {SETTINGS_SECTIONS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            className="settings-nav-item"
            aria-current={activeSection === id ? 'true' : undefined}
            onClick={() => setActiveSection(id)}
          >
            {label}
          </button>
        ))}
      </nav>
      <div className="settings-content">
        <section
          className="settings-card"
          id="settings-profile"
          hidden={activeSection !== 'profile'}
        >
          <h3>Profile</h3>
          <div className="field">
            <label htmlFor="display-name">Display Name</label>
            <input
              id="display-name"
              type="text"
              value={displayName}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder="Your name"
            />
            <p className="settings-hint">Labels your voice in transcripts.</p>
          </div>
        </section>

        <section className="settings-card" id="settings-audio" hidden={activeSection !== 'audio'}>
          <h3>Audio</h3>
          <div className="field">
            <label htmlFor="audio-device">Microphone</label>
            <select
              id="audio-device"
              value={selectedDevice}
              onChange={(e) => handleDeviceChange(e.target.value)}
            >
              {audioDevices.map((device) => (
                <option key={device.deviceId} value={device.deviceId}>
                  {device.label || `Microphone ${device.deviceId.slice(0, 8)}`}
                </option>
              ))}
            </select>
          </div>
        </section>

        <section
          className="settings-card"
          id="settings-transcription"
          hidden={activeSection !== 'transcription'}
        >
          <h3>Transcription</h3>
          <fieldset className="choice-group">
            <legend>Provider</legend>
            {(
              [
                {
                  value: 'local',
                  label: 'Local',
                  detail: 'Private, runs on this Mac with Whisper'
                },
                { value: 'deepgram', label: 'Deepgram', detail: 'Cloud, fast and accurate' }
              ] as const
            ).map((option) => (
              <label
                key={option.value}
                className={`choice-card ${transcriptionProvider === option.value ? 'selected' : ''}`}
              >
                <input
                  type="radio"
                  name="transcription-provider"
                  value={option.value}
                  checked={transcriptionProvider === option.value}
                  onChange={() => {
                    setTranscriptionProvider(option.value)
                    localStorage.setItem('transcriptionProvider', option.value)
                  }}
                />
                <span className="choice-card-label">{option.label}</span>
                <span className="choice-card-detail">{option.detail}</span>
              </label>
            ))}
          </fieldset>

          {transcriptionProvider === 'local' && (
            <div className="field">
              <label htmlFor="whisper-model">Model</label>
              <div className="inline-control">
                <select
                  id="whisper-model"
                  value={whisperModel}
                  onChange={(e) => {
                    const value = e.target.value as WhisperModelName
                    setWhisperModel(value)
                    localStorage.setItem('whisperModel', value)
                  }}
                >
                  <option value="tiny.en">tiny.en (75 MB)</option>
                  <option value="base.en">base.en (142 MB)</option>
                  <option value="small.en">small.en (466 MB) — recommended</option>
                  <option value="medium.en">medium.en (1.5 GB)</option>
                </select>
                <div className="whisper-status">
                  {whisperStatus === 'ready' && <span className="pill pill-success">Ready</span>}
                  {whisperStatus === 'not-downloaded' && (
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={handleDownloadWhisperModel}
                    >
                      Download
                    </button>
                  )}
                  {whisperStatus === 'downloading' && (
                    <span className="download-progress">
                      <span
                        className="download-progress-bar"
                        style={{ width: `${whisperDownloadPct ?? 0}%` }}
                      />
                      <span className="download-progress-label">
                        Downloading {whisperDownloadPct !== null ? `${whisperDownloadPct}%` : ''}
                      </span>
                    </span>
                  )}
                </div>
              </div>
              <div role="alert">{whisperError && <p className="error">{whisperError}</p>}</div>
            </div>
          )}

          {transcriptionProvider === 'deepgram' && (
            <div className="field">
              <label htmlFor="deepgram-key">Deepgram API Key</label>
              <input
                id="deepgram-key"
                type="password"
                value={deepgramKey}
                onChange={(e) => {
                  setDeepgramKey(e.target.value)
                  localStorage.setItem('deepgramApiKey', e.target.value)
                }}
                placeholder="Enter Deepgram API key"
              />
            </div>
          )}
        </section>

        <section className="settings-card" id="settings-ai" hidden={activeSection !== 'ai'}>
          <h3>AI Provider</h3>
          <p className="settings-hint">Used for generating notes and for Ask.</p>
          <div className="field">
            <label htmlFor="notes-provider">Provider</label>
            <select
              id="notes-provider"
              value={notesProvider}
              onChange={(e) => {
                const value = e.target.value as AiProvider
                setNotesProvider(value)
                localStorage.setItem('notesProvider', value)
              }}
            >
              {PROVIDER_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          {notesProvider === 'ollama' && (
            <div className="field">
              <label htmlFor="ollama-url">Ollama URL</label>
              <input
                id="ollama-url"
                type="text"
                value={providerFields.ollamaUrl}
                onChange={(e) => updateProviderField('ollamaUrl', e.target.value)}
                placeholder="http://localhost:11434"
              />
            </div>
          )}

          {notesProvider === 'custom' && (
            <div className="field">
              <label htmlFor="custom-base-url">Base URL</label>
              <input
                id="custom-base-url"
                type="text"
                value={providerFields.customBaseUrl}
                onChange={(e) => updateProviderField('customBaseUrl', e.target.value)}
                placeholder="https://api.example.com/v1"
              />
            </div>
          )}

          {needsKey && (
            <div className="field">
              <label htmlFor="ai-api-key">API Key</label>
              <input
                id="ai-api-key"
                type="password"
                value={activeApiKey}
                onChange={(e) => updateProviderField(`${notesProvider}ApiKey`, e.target.value)}
                placeholder="Enter API key"
              />
            </div>
          )}

          <div className="field">
            <label htmlFor={`${notesProvider}-model`}>Model</label>
            {availableModels.length > 0 ? (
              <select
                id={`${notesProvider}-model`}
                value={providerFields[`${notesProvider}Model`]}
                onChange={(e) => updateProviderField(`${notesProvider}Model`, e.target.value)}
              >
                {/* Keep the saved value selectable even if the fetched list lacks it. */}
                {!availableModels.includes(providerFields[`${notesProvider}Model`]) && (
                  <option value={providerFields[`${notesProvider}Model`]}>
                    {providerFields[`${notesProvider}Model`] || 'Default'}
                  </option>
                )}
                {availableModels.map((model) => (
                  <option key={model} value={model}>
                    {model}
                  </option>
                ))}
              </select>
            ) : (
              <input
                id={`${notesProvider}-model`}
                type="text"
                value={providerFields[`${notesProvider}Model`]}
                onChange={(e) => updateProviderField(`${notesProvider}Model`, e.target.value)}
                placeholder="Model name"
              />
            )}
            <div role="status">
              {modelStatus === 'loading' && <p className="settings-hint">Loading models…</p>}
              {modelStatus === 'error' && (
                <p className="settings-hint" style={{ color: 'var(--color-danger)' }}>
                  Could not load models. Check your connection and settings, or type a model name.
                </p>
              )}
              {modelStatus === 'idle' && availableModels.length === 0 && (
                <p className="settings-hint">
                  {needsKey && !activeApiKey
                    ? 'Enter an API key to load available models.'
                    : needsUrl && !activeBaseUrl
                      ? 'Enter a base URL to load available models.'
                      : 'No models listed. Type a model name.'}
                </p>
              )}
            </div>
            {notesProvider === 'ollama' && (
              <p className="settings-hint">
                Long meetings need a larger context length — raise it in Ollama’s settings.
              </p>
            )}
          </div>
        </section>

        <div id="settings-templates" hidden={activeSection !== 'templates'}>
          <TemplateEditor />
        </div>

        <section className="settings-card" id="settings-tags" hidden={activeSection !== 'tags'}>
          <h3>Tags</h3>
          <div className="tags-settings-list">
            {tags.map((tag) => (
              <div key={tag.id} className="tag-setting-row">
                <span className="tag-dot-large" style={{ background: tag.color }} />
                <input
                  type="text"
                  aria-label={`Name for ${tag.id} tag`}
                  value={tag.name}
                  onChange={(e) => handleTagRename(tag.id, e.target.value)}
                />
              </div>
            ))}
          </div>
        </section>

        <section
          className="settings-card"
          id="settings-storage"
          hidden={activeSection !== 'storage'}
        >
          <h3>Storage</h3>
          <div className="field">
            <label htmlFor="meetings-folder">Meetings Folder</label>
            <div className="storage-picker">
              <input id="meetings-folder" type="text" value={storagePath} readOnly />
              <button type="button" onClick={handlePickFolder}>
                Browse
              </button>
            </div>
            <p className="setup-hint">Meeting transcripts and notes are saved here.</p>
          </div>
        </section>

        <section
          className="settings-card"
          id="settings-detection"
          hidden={activeSection !== 'detection'}
        >
          <h3>Meeting detection</h3>
          <label className="toggle-row">
            <input
              type="checkbox"
              checked={detectZoomMeetings}
              onChange={(e) => handleToggleDetectZoom(e.target.checked)}
            />
            Detect Zoom meetings
          </label>
          <p className="settings-hint">
            Shows a notification when a Zoom call starts. Nothing records until you click it.
          </p>
        </section>

        <section
          className="settings-card"
          id="settings-updates"
          hidden={activeSection !== 'updates'}
        >
          <h3>Updates</h3>
          <div className="updates-row">
            <span>Current version</span>
            <span className="updates-value">{appVersion || '—'}</span>
          </div>

          <div className="updates-status-row">
            <div>
              <div className="updates-status-label">Status</div>
              <div className="updates-status-value">
                {updateStatus.kind === 'idle' && 'Not checked yet'}
                {updateStatus.kind === 'checking' && 'Checking…'}
                {updateStatus.kind === 'up-to-date' && '✓ Up to date'}
                {updateStatus.kind === 'available' && (
                  <>
                    Version {updateStatus.info.version} is available. Run{' '}
                    <code>git pull &amp;&amp; npm run build:mac</code> to update.
                    <div className="updates-inline-actions">
                      <button className="update-banner-primary" onClick={handleViewOnGitHub}>
                        View on GitHub
                      </button>
                    </div>
                  </>
                )}
                {updateStatus.kind === 'error' && 'Check failed. Try again later.'}
                {updateStatus.kind === 'disabled' && 'Update checking disabled in development'}
              </div>
              {updateStatus.kind !== 'idle' &&
                updateStatus.kind !== 'disabled' &&
                updateStatus.kind !== 'error' && (
                  <p className="settings-hint">
                    Last checked:{' '}
                    {'checkedAt' in updateStatus ? formatRelativeTime(updateStatus.checkedAt) : '—'}
                  </p>
                )}
              {updateStatus.kind === 'error' && (
                <p className="settings-hint">
                  Last attempt:{' '}
                  {'checkedAt' in updateStatus ? formatRelativeTime(updateStatus.checkedAt) : '—'}
                </p>
              )}
            </div>
            <button
              type="button"
              className="secondary-button"
              onClick={handleCheckForUpdates}
              disabled={isCheckingNow || isUpdatesDisabled}
            >
              Check for Updates
            </button>
          </div>

          <label className="toggle-row">
            <input
              type="checkbox"
              checked={autoCheckUpdates}
              onChange={(e) => handleToggleAutoCheck(e.target.checked)}
            />
            Automatically check for updates
          </label>
        </section>

        <section
          className="settings-card settings-card-danger"
          id="settings-reset"
          hidden={activeSection !== 'reset'}
        >
          <h3>Reset</h3>
          <p className="settings-hint">
            Re-run the welcome setup, or clear every preference and API key.
          </p>
          <div className="button-row">
            <button className="secondary-button" onClick={onRerunOnboarding}>
              Re-run Onboarding
            </button>
            <button
              className="danger-button"
              onClick={async () => {
                const confirmed = await window.mintAPI.confirm({
                  message: 'Reset all settings?',
                  detail:
                    'Your API keys and preferences will be cleared. Meetings stay in your folder.',
                  confirmLabel: 'Reset All Settings'
                })
                if (confirmed) onResetApp()
              }}
            >
              Reset All Settings
            </button>
          </div>
        </section>
      </div>
    </div>
  )
}
