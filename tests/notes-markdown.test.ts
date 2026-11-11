import { describe, it, expect } from 'vitest'
import {
  parseNotesMarkdown,
  itemToMarkdown,
  sectionToMarkdown
} from '../src/shared/notes-markdown'

const LEGACY_NOTES = [
  '# Notes — Planning',
  '',
  '## Summary',
  'We met to plan the launch.',
  '',
  '## Decisions',
  '- Use Postgres',
  '',
  '## Action Items',
  '- [ ] Ship it — Ana (due: Friday)',
  ''
].join('\n')

const EMPTY_NOTES = [
  '# Notes — Empty',
  '',
  '## Summary',
  'Short.',
  '',
  '## Decisions',
  '- None',
  '',
  '## Action Items',
  '- [ ] None',
  ''
].join('\n')

describe('parseNotesMarkdown', () => {
  it('parses legacy notes format', () => {
    expect(parseNotesMarkdown(LEGACY_NOTES).sections).toEqual([
      { title: 'Summary', format: 'paragraph', items: ['We met to plan the launch.'] },
      { title: 'Decisions', format: 'bullets', items: ['Use Postgres'] },
      { title: 'Action Items', format: 'tasks', items: ['Ship it — Ana (due: Friday)'] }
    ])
  })

  it('drops None placeholders but keeps the empty section', () => {
    expect(parseNotesMarkdown(EMPTY_NOTES).sections).toEqual([
      { title: 'Summary', format: 'paragraph', items: ['Short.'] },
      { title: 'Decisions', format: 'bullets', items: [] },
      { title: 'Action Items', format: 'tasks', items: [] }
    ])
  })

  it('parses multiple paragraphs', () => {
    const { sections } = parseNotesMarkdown('## Summary\nFirst para.\n\nSecond para.\n')
    expect(sections[0].items).toEqual(['First para.', 'Second para.'])
  })

  it('treats [x] as tasks', () => {
    const { sections } = parseNotesMarkdown('## Next\n- [x] Done thing\n')
    expect(sections[0]).toEqual({ title: 'Next', format: 'tasks', items: ['Done thing'] })
  })

  it('round-trips sectionToMarkdown', () => {
    const sections = [
      { title: 'A', format: 'paragraph' as const, items: ['one', 'two'] },
      { title: 'B', format: 'bullets' as const, items: ['x', 'y'] },
      { title: 'C', format: 'tasks' as const, items: ['t1', 't2'] }
    ]
    const markdown = sections.map(sectionToMarkdown).join('\n\n')
    expect(parseNotesMarkdown(markdown).sections).toEqual(sections)
  })

  it('formats items per section format', () => {
    expect(itemToMarkdown('tasks', 'A')).toBe('- [ ] A')
    expect(itemToMarkdown('bullets', 'A')).toBe('- A')
    expect(itemToMarkdown('paragraph', 'A')).toBe('A')
  })

  it('skips the Your notes section', () => {
    const { sections } = parseNotesMarkdown('## your notes\n- A\n  - a\n\n## Summary\nX')
    expect(sections.map((section) => section.title)).toEqual(['Summary'])
  })
})
