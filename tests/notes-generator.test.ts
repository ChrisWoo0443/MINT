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
    expect(buildNotesPrompt(template, baseInput).user).not.toContain("user's own notes")
    const withNotes = buildNotesPrompt(template, { ...baseInput, userNotes: 'remember pricing' })
    expect(withNotes.user).toContain("user's own notes")
    expect(withNotes.user).toContain('remember pricing')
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
})
