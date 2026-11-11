import { describe, it, expect } from 'vitest'
import { noteLinesFromText, mergeWovenNotes, wovenToMarkdown } from '../src/shared/woven-notes'

const notes = (body: string): string =>
  `# Notes — x\n\n## Your notes\n${body}\n\n## Summary\nShipped.`

describe('woven notes', () => {
  it('normalizes legacy my-notes content', () => {
    expect(
      noteLinesFromText(
        '- Pricing\n\n* Rollout\n- [ ] Ask Dana\n- [x] Done\n## Action items\nplain'
      )
    ).toEqual(['Pricing', 'Rollout', 'Ask Dana', 'Done', 'Action items', 'plain'])
  })
  it('weaves exact matches and ignores case, spacing and trailing punctuation', () => {
    const { lines, sections } = mergeWovenNotes(
      'Pricing copy feels off\nonboarding v2 next tue?',
      notes(
        '- pricing  copy feels off.\n  - Rewrite by Friday\n- Onboarding v2 next Tue?\n  - Ships Tuesday\n  - Behind a flag'
      )
    )
    expect(lines).toEqual([
      { text: 'Pricing copy feels off', details: ['Rewrite by Friday'], stale: false },
      { text: 'onboarding v2 next tue?', details: ['Ships Tuesday', 'Behind a flag'], stale: false }
    ])
    expect(sections.map((s) => s.title)).toEqual(['Summary'])
  })
  it('marks an edited line stale when the gap counts line up', () => {
    const { lines } = mergeWovenNotes('A\nB edited\nC', notes('- A\n  - a\n- B\n  - b\n- C\n  - c'))
    expect(lines[1]).toEqual({ text: 'B edited', details: ['b'], stale: true })
  })
  it('new line after generation gets no details', () => {
    const { lines } = mergeWovenNotes('A\nNew thought\nB', notes('- A\n  - a\n- B\n  - b'))
    expect(lines[1]).toEqual({ text: 'New thought', details: [], stale: false })
  })
  it('drops anchors the user never wrote', () => {
    const { lines } = mergeWovenNotes('A', notes('- A\n  - a\n- Invented\n  - x'))
    expect(lines).toEqual([{ text: 'A', details: ['a'], stale: false }])
  })
  it('matches duplicate user lines one-to-one in order', () => {
    const { lines } = mergeWovenNotes('Same\nSame', notes('- Same\n  - first\n- Same\n  - second'))
    expect(lines.map((l) => l.details)).toEqual([['first'], ['second']])
  })
  it('missing section gives lines without details', () => {
    const { lines, sections } = mergeWovenNotes('A\nB', '# Notes — x\n\n## Summary\nShipped.')
    expect(lines).toEqual([
      { text: 'A', details: [], stale: false },
      { text: 'B', details: [], stale: false }
    ])
    expect(sections).toHaveLength(1)
  })
  it('keeps a user line that says None', () => {
    expect(mergeWovenNotes('None', notes('- None\n  - Nothing came up')).lines[0]).toEqual({
      text: 'None',
      details: ['Nothing came up'],
      stale: false
    })
  })
  it('renders woven markdown with stale marker', () => {
    expect(
      wovenToMarkdown([
        { text: 'A', details: ['a'], stale: false },
        { text: 'B', details: ['b'], stale: true },
        { text: 'C', details: [], stale: false }
      ])
    ).toBe('## Your notes\n- A\n  - a\n- B (out of date)\n  - b\n- C')
    expect(wovenToMarkdown([])).toBe('')
  })

  it('matches a long line to an anchor holding its first 300 characters', () => {
    const longLine = 'x'.repeat(400)
    const { lines } = mergeWovenNotes(longLine, `## Your notes\n- ${longLine.slice(0, 300)}\n  - d`)
    expect(lines).toEqual([{ text: longLine, details: ['d'], stale: false }])
  })
})
