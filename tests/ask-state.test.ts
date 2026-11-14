import { describe, expect, it } from 'vitest'
import {
  isCurrentQuery,
  isPendingVisible,
  shouldAdoptCompletedChat,
  shouldRestoreInput
} from '../src/renderer/src/lib/ask-state'

describe('ask state decisions', () => {
  it('adopts the completed chat only when the user stayed put', () => {
    expect(shouldAdoptCompletedChat(null, null)).toBe(true)
    expect(shouldAdoptCompletedChat('a', 'a')).toBe(true)
    expect(shouldAdoptCompletedChat('a', 'b')).toBe(false)
    expect(shouldAdoptCompletedChat(null, 'b')).toBe(false)
  })

  it('puts a failed question back only when still on the chat and the box is empty', () => {
    expect(shouldRestoreInput('a', 'a', '')).toBe(true)
    expect(shouldRestoreInput(null, null, '  ')).toBe(true)
    expect(shouldRestoreInput('a', 'a', 'new question')).toBe(false)
    expect(shouldRestoreInput('a', 'b', '')).toBe(false)
  })

  it('shows the pending bubble only under the chat that sent it', () => {
    expect(isPendingVisible(null, null)).toBe(false)
    expect(isPendingVisible({ chatId: 'a', question: 'q' }, 'a')).toBe(true)
    expect(isPendingVisible({ chatId: 'a', question: 'q' }, 'b')).toBe(false)
    expect(isPendingVisible({ chatId: null, question: 'q' }, null)).toBe(true)
  })

  it('ignores quick answers for an outdated query', () => {
    expect(isCurrentQuery('roadmap', ' roadmap ')).toBe(true)
    expect(isCurrentQuery('roadmap', 'roadmap q3')).toBe(false)
  })
})
