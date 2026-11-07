import { describe, expect, it } from 'vitest'
import { listingRequirements, modelToPersist } from '../src/renderer/src/lib/ai-config'

describe('provider settings helpers', () => {
  it('lists custom models with only a base URL', () => {
    expect(listingRequirements('custom')).toEqual({ key: false, url: true })
    expect(listingRequirements('ollama')).toEqual({ key: false, url: true })
    expect(listingRequirements('openai')).toEqual({ key: true, url: false })
  })

  it('persists the first model only when none is saved', () => {
    expect(modelToPersist('', ['llama3', 'mistral'])).toBe('llama3')
    expect(modelToPersist('mistral', ['llama3'])).toBeUndefined()
    expect(modelToPersist('', [])).toBeUndefined()
  })
})
