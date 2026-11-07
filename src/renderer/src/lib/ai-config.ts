import type { AiConfig, AiProvider } from '../../../shared/api-types'

function read(key: string): string | undefined {
  try {
    return localStorage.getItem(key) || undefined
  } catch {
    return undefined
  }
}

// Empty strings are omitted: the main-process schema rejects '' for apiKey.
function withoutEmpty(config: AiConfig): AiConfig {
  return Object.fromEntries(
    Object.entries(config).filter(([, value]) => value !== undefined && value !== '')
  ) as unknown as AiConfig
}

export function getAiConfig(): AiConfig {
  const provider = (read('notesProvider') as AiProvider | undefined) ?? 'openai'
  switch (provider) {
    case 'anthropic':
      return withoutEmpty({
        provider,
        apiKey: read('anthropicApiKey'),
        model: read('anthropicModel')
      })
    case 'gemini':
      return withoutEmpty({ provider, apiKey: read('geminiApiKey'), model: read('geminiModel') })
    case 'ollama':
      return withoutEmpty({ provider, baseUrl: read('ollamaUrl'), model: read('ollamaModel') })
    case 'custom':
      return withoutEmpty({
        provider,
        baseUrl: read('customBaseUrl'),
        apiKey: read('customApiKey'),
        model: read('customModel')
      })
    default:
      return withoutEmpty({
        provider: 'openai',
        apiKey: read('openaiApiKey'),
        model: read('openaiModel')
      })
  }
}

// What must be filled in before the model list can be fetched. Custom endpoints
// (LM Studio etc.) may be keyless, so they only need a base URL.
export function listingRequirements(provider: AiProvider): { key: boolean; url: boolean } {
  return {
    key: provider !== 'ollama' && provider !== 'custom',
    url: provider === 'ollama' || provider === 'custom'
  }
}

// First listed model, only when nothing is saved yet and the provider has no
// usable built-in default (the others fall back to their own default).
export function modelToPersist(
  provider: AiProvider,
  savedModel: string,
  listedModels: string[]
): string | undefined {
  if (provider !== 'ollama' && provider !== 'custom') return undefined
  return savedModel ? undefined : listedModels[0]
}
