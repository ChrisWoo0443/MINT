import { useEffect, useState } from 'react'
import { getAiConfig, listingRequirements } from '../lib/ai-config'

const DEFAULT_OLLAMA_URL = 'http://localhost:11434'

// Shares the Settings model key, so a pick here also applies to note generation.
export function AskModelPicker(): React.JSX.Element | null {
  const [modelKey] = useState(() => `${getAiConfig().provider}Model`)
  const [model, setModel] = useState(() => localStorage.getItem(modelKey) || '')
  const [models, setModels] = useState<string[]>([])

  useEffect(() => {
    const config = getAiConfig()
    const { key, url } = listingRequirements(config.provider)
    const baseUrl = config.baseUrl ?? (config.provider === 'ollama' ? DEFAULT_OLLAMA_URL : '')
    if ((key && !config.apiKey) || (url && !baseUrl)) return
    let cancelled = false
    const request =
      config.provider === 'ollama'
        ? window.mintAPI.listOllamaModels(baseUrl)
        : window.mintAPI.listModels(config)
    request
      .then((listed) => {
        if (!cancelled) setModels(listed ?? [])
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  if (models.length === 0) return null
  return (
    <select
      className="ask-model-select"
      aria-label="Model"
      title="Model for answers and notes"
      value={model}
      onChange={(event) => {
        setModel(event.target.value)
        localStorage.setItem(modelKey, event.target.value)
      }}
    >
      {!models.includes(model) && <option value={model}>{model || 'Default'}</option>}
      {models.map((listedModel) => (
        <option key={listedModel} value={listedModel}>
          {listedModel}
        </option>
      ))}
    </select>
  )
}
