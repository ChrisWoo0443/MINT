import { describe, expect, it } from 'vitest'
import { listingRequirements, modelToPersist } from '../src/renderer/src/lib/ai-config'

describe('provider settings helpers', () => {
  it('lists custom models with only a base URL', () => {
    expect(listingRequirements('custom')).toEqual({ key: false, url: true })
    expect(listingRequirements('ollama')).toEqual({ key: false, url: true })
    expect(listingRequirements('openai')).toEqual({ key: true, url: false })
  })

  it('auto-persists the first model only for providers without a built-in default', () => {
    expect(modelToPersist('ollama', '', ['llama3', 'mistral'])).toBe('llama3')
    expect(modelToPersist('custom', '', ['m1'])).toBe('m1')
    expect(modelToPersist('ollama', 'mistral', ['llama3'])).toBeUndefined()
    expect(modelToPersist('ollama', '', [])).toBeUndefined()
    expect(modelToPersist('openai', '', ['babbage'])).toBeUndefined()
    expect(modelToPersist('anthropic', '', ['x'])).toBeUndefined()
    expect(modelToPersist('gemini', '', ['embedding-001'])).toBeUndefined()
  })
})
