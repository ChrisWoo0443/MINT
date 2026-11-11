import { describe, it, expect } from 'vitest'
import {
  assertUsableNotes,
  buildNotesPrompt,
  cleanNotesMarkdown
} from '../src/main/services/notes-generator'
import { BUILT_IN_TEMPLATES } from '../src/shared/note-templates'

const template = BUILT_IN_TEMPLATES.find((candidate) => candidate.id === 'general')!
const baseInput = {
  title: 'Q2 Planning',
  startedAt: '2026-05-03T10:00:00Z',
  transcript: 'Alice: Hello',
  userNotes: ''
}

describe('buildNotesPrompt', () => {
  it('lists every section title with its format', () => {
    const { system } = buildNotesPrompt(template, baseInput)
    for (const section of template.sections) {
      expect(system).toContain(`## ${section.title} (${section.format})`)
    }
  })

  it('includes user notes block only when non-empty', () => {
    expect(buildNotesPrompt(template, baseInput).user).not.toContain("user's note lines")
    const withNotes = buildNotesPrompt(template, { ...baseInput, userNotes: 'remember pricing' })
    expect(withNotes.user).toContain("user's note lines")
    expect(withNotes.user).toContain('remember pricing')
  })

  it("asks for a woven section with the user's exact lines", () => {
    const { system, user } = buildNotesPrompt(template, {
      ...baseInput,
      userNotes: '- Pricing\nRollout'
    })
    expect(system).toContain('## Your notes')
    expect(system).toContain('Not discussed in the meeting')
    expect(user).toContain('Pricing\nRollout')
    expect(user).not.toContain('- Pricing')
  })

  it('lists the woven section first among the sections to write', () => {
    const sectionsHeader = 'in this order, each starting with its "## " heading:\n'
    const withNotes = buildNotesPrompt(template, { ...baseInput, userNotes: 'Pricing' }).system
    expect(withNotes).toContain(`${sectionsHeader}## Your notes`)
    const withoutNotes = buildNotesPrompt(template, baseInput).system
    expect(withoutNotes).toContain(`${sectionsHeader}## ${template.sections[0].title} (`)
  })

  it('caps note lines sent to the model', () => {
    const lines = Array.from({ length: 150 }, (_, index) => `L${index + 1} `.padEnd(400, 'x'))
    const { user } = buildNotesPrompt(template, { ...baseInput, userNotes: lines.join('\n') })
    expect(user).toContain(lines[99].slice(0, 300))
    expect(user).not.toContain(lines[99].slice(0, 301))
    expect(user).not.toContain('L101 ')
  })

  it('leaves the prompt unchanged without user notes', () => {
    const { system, user } = buildNotesPrompt(template, baseInput)
    expect(system).not.toContain('Your notes')
    expect(user).toBe(
      'Meeting: Q2 Planning\nStarted: 2026-05-03T10:00:00Z\n\nTranscript:\nAlice: Hello'
    )
    expect(buildNotesPrompt(template, { ...baseInput, userNotes: '  \n\n' })).toEqual({
      system,
      user
    })
  })

  it('includes meeting title and startedAt in user message', () => {
    const { user } = buildNotesPrompt(template, baseInput)
    expect(user).toContain('Q2 Planning')
    expect(user).toContain('2026-05-03T10:00:00Z')
    expect(user).toContain('Alice: Hello')
  })
})

describe('cleanNotesMarkdown', () => {
  it('strips fences and preamble', () => {
    expect(cleanNotesMarkdown('```markdown\nHere are notes:\n## Summary\nText\n```')).toBe(
      '## Summary\nText'
    )
  })

  it('returns trimmed text when no heading present', () => {
    expect(cleanNotesMarkdown('  just text \n')).toBe('just text')
  })
})

describe('assertUsableNotes', () => {
  it('rejects empty output', () => {
    expect(() => assertUsableNotes('')).toThrow('The model returned no notes')
  })
  it('rejects text without headings', () => {
    expect(() => assertUsableNotes('Sorry, I cannot help with that.')).toThrow(
      'The model returned no notes'
    )
  })
  it('accepts notes with a section', () => {
    expect(() => assertUsableNotes('## Summary\n\nWe met.')).not.toThrow()
  })

  it('accepts a reply with only template sections when the user had notes', () => {
    expect(() => assertUsableNotes('## Summary\nX')).not.toThrow()
  })

  it('accepts a reply with only the woven section', () => {
    expect(() => assertUsableNotes('## Your notes\n- A\n  - a')).not.toThrow()
  })
})
