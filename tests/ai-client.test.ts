import { describe, it, expect, vi, beforeEach } from 'vitest'

const openAiConstructorOptions: Array<Record<string, unknown>> = []
const openAiRequestBodies: Array<Record<string, unknown>> = []
let openAiModelIds: string[] = []
const anthropicStreamRequests: Array<Record<string, unknown>> = []
let anthropicFinalMessage: { content: unknown[]; stop_reason?: string }

vi.mock('openai', () => ({
  default: class {
    constructor(options: Record<string, unknown>) {
      openAiConstructorOptions.push(options)
    }
    chat = {
      completions: {
        create: async (body: Record<string, unknown>) => {
          openAiRequestBodies.push(body)
          return { choices: [{ message: { content: 'ok' } }] }
        }
      }
    }
    models = { list: async () => ({ data: openAiModelIds.map((id) => ({ id })) }) }
  }
}))

vi.mock('@anthropic-ai/sdk', () => ({
  default: class {
    beta = {
      messages: {
        stream: (body: Record<string, unknown>) => {
          anthropicStreamRequests.push(body)
          return { finalMessage: async () => anthropicFinalMessage }
        }
      }
    }
    models = { list: async () => ({ data: [{ id: 'claude-opus-5-5' }] }) }
  }
}))

import { complete, listModels, resolveModel } from '../src/main/services/ai-client'

const prompt = { system: 'sys', user: 'usr' }

interface OllamaRequestBody {
  model: string
  stream: boolean
  messages: Array<{ role: string; content: string }>
  options: { num_ctx: number }
}

beforeEach(() => {
  openAiConstructorOptions.length = 0
  openAiRequestBodies.length = 0
  anthropicStreamRequests.length = 0
  anthropicFinalMessage = { content: [{ type: 'text', text: 'ok' }], stop_reason: 'end_turn' }
})

describe('ai-client openai-compatible routing', () => {
  it('routes gemini through openai client with gemini base url', async () => {
    await complete({ provider: 'gemini', apiKey: 'k' }, prompt)
    expect(openAiConstructorOptions[0].baseURL).toBe(
      'https://generativelanguage.googleapis.com/v1beta/openai/'
    )
    expect(openAiRequestBodies[0].model).toBe('gemini-3.8-flash')
    expect(openAiRequestBodies[0].temperature).toBe(0.2)
  })

  it('sends ollama chats to the native api with a context window that fits the prompt', async () => {
    const requests: Array<{ url: string; body: OllamaRequestBody }> = []
    vi.stubGlobal('fetch', async (url: string, init: { body: string }) => {
      requests.push({ url, body: JSON.parse(init.body) })
      return { ok: true, json: async () => ({ message: { content: '## Summary\nok' } }) }
    })
    const longPrompt = { system: 'rules', user: 'x'.repeat(26_000) }
    const result = await complete(
      { provider: 'ollama', baseUrl: 'http://localhost:11434' },
      longPrompt
    )
    vi.unstubAllGlobals()

    expect(result).toBe('## Summary\nok')
    expect(requests[0].url).toBe('http://localhost:11434/api/chat')
    expect(requests[0].body.model).toBe('llama3.2:latest')
    expect(requests[0].body.stream).toBe(false)
    expect(requests[0].body.messages[0]).toEqual({ role: 'system', content: 'rules' })
    // 26k characters is roughly 6.5k+ tokens; the default 2-4k window would cut off the system prompt.
    expect(requests[0].body.options.num_ctx).toBeGreaterThanOrEqual(12_000)
    expect(openAiRequestBodies).toHaveLength(0)
  })

  it('surfaces an ollama http error', async () => {
    vi.stubGlobal('fetch', async () => ({
      ok: false,
      status: 404,
      text: async () => 'model not found'
    }))
    await expect(complete({ provider: 'ollama' }, prompt)).rejects.toThrow(/404.*model not found/)
    vi.unstubAllGlobals()
  })

  it('routes custom to the given base url', async () => {
    await complete(
      { provider: 'custom', baseUrl: 'https://api.groq.com/openai/v1', model: 'm1' },
      prompt
    )
    expect(openAiConstructorOptions[0].baseURL).toBe('https://api.groq.com/openai/v1')
    expect(openAiRequestBodies[0].model).toBe('m1')
  })

  it('throws when custom has no model', async () => {
    await expect(
      complete({ provider: 'custom', baseUrl: 'https://x.example/v1' }, prompt)
    ).rejects.toThrow(/Choose a model/)
    expect(() => resolveModel({ provider: 'custom' })).toThrow('Choose a model in Settings.')
  })

  it('strips models/ prefix for gemini', async () => {
    openAiModelIds = ['models/gemini-3.8-flash']
    expect(await listModels({ provider: 'gemini', apiKey: 'k' })).toEqual(['gemini-3.8-flash'])
  })
})

describe('ai-client anthropic', () => {
  it('has no temperature and enables fallbacks for opus 5.5', async () => {
    await complete({ provider: 'anthropic', apiKey: 'k' }, prompt)
    const request = anthropicStreamRequests[0]
    expect(request.model).toBe('claude-opus-5-5')
    expect(request.max_tokens).toBe(16000)
    expect(request.system).toBe('sys')
    expect(request.messages).toEqual([{ role: 'user', content: 'usr' }])
    expect(request.betas).toEqual(['server-side-fallback-2026-07-01'])
    expect(request.fallbacks).toBe('default')
    expect('temperature' in request).toBe(false)
  })

  it('omits fallbacks for claude-haiku-5-5', async () => {
    await complete({ provider: 'anthropic', apiKey: 'k', model: 'claude-haiku-5-5' }, prompt)
    const request = anthropicStreamRequests[0]
    expect('betas' in request).toBe(false)
    expect('fallbacks' in request).toBe(false)
  })

  it('joins text blocks and ignores thinking blocks', async () => {
    anthropicFinalMessage = {
      content: [
        { type: 'thinking', thinking: '' },
        { type: 'text', text: 'A' },
        { type: 'text', text: 'B' }
      ],
      stop_reason: 'end_turn'
    }
    expect(await complete({ provider: 'anthropic', apiKey: 'k' }, prompt)).toBe('AB')
  })

  it('refusal throws a readable error', async () => {
    anthropicFinalMessage = { content: [], stop_reason: 'refusal' }
    await expect(complete({ provider: 'anthropic', apiKey: 'k' }, prompt)).rejects.toThrow(
      /declined/i
    )
  })
})
