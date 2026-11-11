import OpenAI from 'openai'
import Anthropic from '@anthropic-ai/sdk'
import type { AiConfig, AiProvider } from '../../shared/api-types'

export const DEFAULT_MODELS: Record<AiProvider, string | undefined> = {
  openai: 'gpt-4o',
  anthropic: 'claude-opus-5-5',
  gemini: 'gemini-3.8-flash',
  ollama: 'llama3.2:latest',
  custom: undefined
}

const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/openai/'
const DEFAULT_OLLAMA_URL = 'http://localhost:11434'
const ANTHROPIC_MAX_TOKENS = 16000
const FALLBACK_BETA = 'server-side-fallback-2026-07-01'
const MODELS_WITH_FALLBACKS = new Set([
  'claude-fable-5-1',
  'claude-opus-5-5',
  'claude-opus-5',
  'claude-sonnet-5-5'
])

export function resolveModel(config: AiConfig): string {
  const model = config.model || DEFAULT_MODELS[config.provider]
  if (!model) throw new Error('Choose a model in Settings.')
  return model
}

function createOpenAiCompatibleClient(config: AiConfig): OpenAI {
  switch (config.provider) {
    case 'gemini':
      return new OpenAI({ apiKey: config.apiKey, baseURL: GEMINI_BASE_URL })
    case 'ollama':
      return new OpenAI({
        apiKey: 'ollama',
        baseURL: `${config.baseUrl || DEFAULT_OLLAMA_URL}/v1`
      })
    case 'custom':
      // Local servers (LM Studio) often need no key, but the SDK rejects an empty one.
      return new OpenAI({ apiKey: config.apiKey || 'none', baseURL: config.baseUrl })
    default:
      return new OpenAI({ apiKey: config.apiKey })
  }
}

async function completeWithAnthropic(
  config: AiConfig,
  prompt: { system: string; user: string }
): Promise<string> {
  const model = resolveModel(config)
  const client = new Anthropic({ apiKey: config.apiKey })
  const message = await client.beta.messages
    .stream({
      model,
      max_tokens: ANTHROPIC_MAX_TOKENS,
      system: prompt.system,
      messages: [{ role: 'user', content: prompt.user }],
      ...(MODELS_WITH_FALLBACKS.has(model)
        ? { betas: [FALLBACK_BETA], fallbacks: 'default' as const }
        : {})
    })
    .finalMessage()
  if (message.stop_reason === 'refusal') {
    throw new Error('The model declined this request. Try a different model.')
  }
  return message.content.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('')
}

// Ollama's OpenAI-compatible endpoint runs with the server's default context (often 2-4k tokens)
// and silently drops the start of longer prompts, which is where the instructions live. The native
// API accepts num_ctx, so size the window to the prompt (about 3 characters per token, plus room
// for the reply).
const OLLAMA_REPLY_TOKENS = 2048
const OLLAMA_MIN_CONTEXT = 8192
const OLLAMA_MAX_CONTEXT = 131072

function ollamaContextLength(prompt: { system: string; user: string }): number {
  const promptTokens = Math.ceil((prompt.system.length + prompt.user.length) / 3)
  const needed = Math.ceil((promptTokens + OLLAMA_REPLY_TOKENS) / 2048) * 2048
  return Math.min(OLLAMA_MAX_CONTEXT, Math.max(OLLAMA_MIN_CONTEXT, needed))
}

async function completeWithOllama(
  config: AiConfig,
  prompt: { system: string; user: string }
): Promise<string> {
  const response = await fetch(`${config.baseUrl || DEFAULT_OLLAMA_URL}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: resolveModel(config),
      stream: false,
      messages: [
        { role: 'system', content: prompt.system },
        { role: 'user', content: prompt.user }
      ],
      options: { temperature: 0.2, num_ctx: ollamaContextLength(prompt) }
    })
  })
  if (!response.ok) {
    throw new Error(`Ollama returned ${response.status}: ${await response.text()}`)
  }
  const data = (await response.json()) as { message?: { content?: string } }
  return data.message?.content ?? ''
}

export async function complete(
  config: AiConfig,
  prompt: { system: string; user: string }
): Promise<string> {
  if (config.provider === 'anthropic') return completeWithAnthropic(config, prompt)
  if (config.provider === 'ollama') return completeWithOllama(config, prompt)
  const model = resolveModel(config)
  const response = await createOpenAiCompatibleClient(config).chat.completions.create({
    model,
    temperature: 0.2,
    messages: [
      { role: 'system', content: prompt.system },
      { role: 'user', content: prompt.user }
    ]
  })
  return response.choices[0]?.message?.content ?? ''
}

export async function listModels(config: AiConfig): Promise<string[]> {
  if (config.provider === 'anthropic') {
    const page = await new Anthropic({ apiKey: config.apiKey }).models.list()
    return page.data.map((model) => model.id)
  }
  const page = await createOpenAiCompatibleClient(config).models.list()
  const ids = page.data.map((model) => model.id.replace(/^models\//, ''))
  if (config.provider !== 'openai') return ids.sort()
  // Keep chat-completion families, drop audio/embedding/image/moderation models.
  const chatPattern = /^(gpt-|o\d|chatgpt-)/i
  const excludePattern =
    /(audio|realtime|tts|whisper|embedding|moderation|dall-e|image|search|transcribe)/i
  return ids.filter((id) => chatPattern.test(id) && !excludePattern.test(id)).sort()
}
