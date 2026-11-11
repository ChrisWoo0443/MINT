import { describe, it, expect } from 'vitest'
import { buildExportMarkdown, markdownToHtml } from '../src/main/services/export'

const base = {
  title: 'Standup',
  startedAt: '2026-11-06T10:00:00.000Z',
  myNotes: '',
  notesMarkdown: '# Notes — Standup\n\n## Summary\n\nAll good.\n'
}

describe('buildExportMarkdown', () => {
  it('includes my notes section only when non-empty', () => {
    expect(buildExportMarkdown(base)).not.toContain('## Your notes')
    const withNotes = buildExportMarkdown({ ...base, myNotes: 'my thoughts' })
    expect(withNotes).toContain('## Your notes\n- my thoughts')
  })

  it('weaves my notes into export', () => {
    const markdown = buildExportMarkdown({
      ...base,
      myNotes: 'A\nB',
      notesMarkdown: '# Notes — t\n\n## Your notes\n- A\n  - a\n\n## Summary\nS'
    })
    expect(markdown).toContain('## Your notes\n- A\n  - a\n- B')
    expect(markdown).toContain('## Summary')
    expect(markdown.split('## Your notes')).toHaveLength(2)
    expect(markdown).not.toContain('## My Notes')
  })

  it('exports my notes alone when no notes file', () => {
    const markdown = buildExportMarkdown({ ...base, notesMarkdown: '', myNotes: '- A' })
    expect(markdown).toContain('## Your notes\n- A')
  })

  it("drops the notes file's own # Notes title line", () => {
    const markdown = buildExportMarkdown(base)
    expect(markdown).not.toContain('# Notes — Standup')
    expect(markdown.startsWith('# Standup')).toBe(true)
    expect(markdown).toContain('## Summary')
  })

  it('includes transcript only when provided', () => {
    expect(buildExportMarkdown(base)).not.toContain('## Transcript')
    const markdown = buildExportMarkdown({
      ...base,
      transcript: [{ speaker: 'Ann', content: 'hi', timestampStart: 65, timestampEnd: 66 }]
    })
    expect(markdown).toContain('## Transcript')
    expect(markdown).toContain('[01:05] **Ann**: hi')
  })
})

describe('markdownToHtml', () => {
  it('renders one level of nested bullets', () => {
    expect(markdownToHtml('- A\n  - a\n- B')).toBe(
      '<ul><li>A<ul><li>a</li></ul></li><li>B</li></ul>'
    )
  })

  it('converts headings bullets and tasks to html', () => {
    expect(markdownToHtml('## A')).toBe('<h2>A</h2>')
    expect(markdownToHtml('- b')).toBe('<ul><li>b</li></ul>')
    expect(markdownToHtml('- [ ] c')).toContain('<li><input type="checkbox" disabled> c</li>')
    expect(markdownToHtml('- [x] d')).toContain(
      '<li><input type="checkbox" disabled checked> d</li>'
    )
    expect(markdownToHtml('**X**')).toBe('<p><strong>X</strong></p>')
  })

  it('escapes html special characters', () => {
    expect(markdownToHtml('<script>&')).toBe('<p>&lt;script&gt;&amp;</p>')
  })

  it('escapes markup inside bold', () => {
    const html = markdownToHtml('**<img src=x onerror=alert(1)>**')
    expect(html).toContain('<strong>&lt;img src=x onerror=alert(1)&gt;</strong>')
    expect(html).not.toContain('<img')
  })
})
