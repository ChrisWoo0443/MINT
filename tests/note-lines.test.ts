import { describe, expect, it } from 'vitest'
import {
  appendLines,
  mergeWithPrevious,
  pasteLines,
  splitLine,
  wovenForLines
} from '../src/renderer/src/lib/note-lines'

describe('note line editing', () => {
  it('splits a line at the caret', () => {
    expect(splitLine(['abcd'], 0, 2)).toEqual({
      lines: ['ab', 'cd'],
      focus: { index: 1, caret: 0 }
    })
  })

  it('merges a line into the previous one', () => {
    expect(mergeWithPrevious(['ab', 'cd'], 1)).toEqual({
      lines: ['abcd'],
      focus: { index: 0, caret: 2 }
    })
  })

  it('removes an empty line when merging', () => {
    expect(mergeWithPrevious(['ab', ''], 1)).toEqual({
      lines: ['ab'],
      focus: { index: 0, caret: 2 }
    })
  })

  it('does nothing when merging the first line', () => {
    expect(mergeWithPrevious(['ab'], 0)).toEqual({
      lines: ['ab'],
      focus: { index: 0, caret: 0 }
    })
  })

  it('pastes multi-line text as separate lines at the caret', () => {
    expect(pasteLines(['xy'], 0, 1, 'a\nb\nc')).toEqual({
      lines: ['xa', 'b', 'cy'],
      focus: { index: 2, caret: 1 }
    })
  })

  it('appends lines and ignores blanks', () => {
    expect(appendLines(['a'], ['', 'b']).lines).toEqual(['a', 'b'])
  })

  it('maps woven lines onto non-blank editor lines', () => {
    const wovenA = { text: 'A', details: ['a'], stale: false }
    const wovenB = { text: 'B', details: ['b'], stale: true }
    expect(wovenForLines(['A', '', 'B'], [wovenA, wovenB])).toEqual([wovenA, null, wovenB])
  })
})
