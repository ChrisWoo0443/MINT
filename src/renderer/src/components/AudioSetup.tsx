import { useState, useEffect, useRef } from 'react'

interface AudioSetupProps {
  onComplete: (displayName: string) => void
}

export function AudioSetup({ onComplete }: AudioSetupProps): React.JSX.Element {
  const [displayName, setDisplayName] = useState('')
  const [storagePath, setStoragePath] = useState('')
  const [error, setError] = useState('')
  const displayNameRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    window.mintAPI.getStoragePath().then(setStoragePath)
  }, [])

  const handlePickFolder = async (): Promise<void> => {
    const picked = await window.mintAPI.pickStorageFolder()
    if (picked) {
      setStoragePath(picked)
      await window.mintAPI.setStoragePath(picked)
    }
  }

  const handleSubmit = (): void => {
    if (!displayName.trim()) {
      setError('Enter your name to continue.')
      displayNameRef.current?.focus()
      return
    }
    onComplete(displayName)
  }

  return (
    <div className="audio-setup">
      <div className="audio-setup-card">
        <div className="setup-step">
          <h1>Welcome to MINT</h1>
          <p>Meeting Intelligence Notes & Transcription</p>
          <div className="setup-step-content">
            <p className="setup-tagline">Just press <strong>Start Recording</strong> and let MINT do the rest.</p>

            <label htmlFor="display-name">Your Name</label>
            <input
              ref={displayNameRef}
              id="display-name"
              type="text"
              value={displayName}
              onChange={(e) => {
                setDisplayName(e.target.value)
                setError('')
              }}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'display-name-error' : undefined}
              placeholder="Enter your display name"
              onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
            />
            <p className="setup-hint">This is used to label your voice in meeting transcripts.</p>

            <label htmlFor="storage-path">Storage Folder</label>
            <div className="storage-picker">
              <input
                id="storage-path"
                type="text"
                value={storagePath}
                readOnly
                placeholder="Choose a folder..."
              />
              <button type="button" onClick={handlePickFolder}>
                Browse
              </button>
            </div>
            <p className="setup-hint">Meeting transcripts and notes will be saved here.</p>

            <p className="setup-disclaimer">Headphones are highly recommended. Without them, your microphone may pick up speaker audio and cause duplicate transcriptions.</p>
          </div>
          {error && (
            <p id="display-name-error" className="error">
              {error}
            </p>
          )}
          <button onClick={handleSubmit}>Get Started</button>
        </div>
      </div>
    </div>
  )
}
