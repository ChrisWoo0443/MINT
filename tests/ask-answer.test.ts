import { describe, expect, it } from 'vitest'
import type { AskSource } from '../src/shared/api-types'
import { citationNumbers, parseAnswer } from '../src/renderer/src/lib/ask-answer'

describe('parseAnswer', () => {
  it('turns a heading followed by a list into a card', () => {
    const text = 'Here you go.\n\n**Assigned to you**\n- Draft the deck [1]\n- Confirm budget'
    expect(parseAnswer(text)).toEqual([
      { kind: 'paragraph', text: 'Here you go.' },
      {
        kind: 'card',
        title: 'Assigned to you',
        ordered: false,
        items: ['Draft the deck [1]', 'Confirm budget']
      }
    ])
  })

  it('keeps lists without a heading plain and reads markdown headings and numbered lists', () => {
    const text =
      '- one\n- two\n\n## Next steps\n1. call Riley\n2) send form\n\n### Notes\nJust text\nmore text'
    expect(parseAnswer(text)).toEqual([
      { kind: 'list', ordered: false, items: ['one', 'two'] },
      { kind: 'card', title: 'Next steps', ordered: true, items: ['call Riley', 'send form'] },
      { kind: 'heading', text: 'Notes' },
      { kind: 'paragraph', text: 'Just text more text' }
    ])
  })

  it('joins wrapped list lines onto the item above', () => {
    expect(parseAnswer('- a long\n  item\n- b')).toEqual([
      { kind: 'list', ordered: false, items: ['a long item', 'b'] }
    ])
  })
})

describe('citationNumbers', () => {
  const source = (meetingId: string, citation?: number): AskSource => ({
    meetingId,
    title: meetingId,
    startedAt: '2026-01-01T00:00:00.000Z',
    ...(citation !== undefined && { citation })
  })

  it('numbers stored citations by their place in the source list', () => {
    const map = citationNumbers('x [7] y [3]', [source('a', 7), source('b', 3)])
    expect([...map]).toEqual([
      [7, 1],
      [3, 2]
    ])
  })

  it('derives numbers from first appearance for older chats when counts line up', () => {
    const map = citationNumbers('[6] then [2] then [6]', [source('a'), source('b')])
    expect([...map]).toEqual([
      [6, 1],
      [2, 2]
    ])
  })

  it('gives up on older chats whose citations do not line up with the sources', () => {
    expect(citationNumbers('[1] [9]', [source('a')]).size).toBe(0)
  })
})
