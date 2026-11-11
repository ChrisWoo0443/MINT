import type { NoteData, NoteSection, SectionFormat } from './api-types'

// Kept local: woven-notes.ts imports this module, so importing back would be circular.
const WOVEN_SECTION_TITLE = 'Your notes'
const TASK_LINE = /^-\s*\[[ xX]\]\s*(.*)$/
const BULLET_LINE = /^-\s+(.*)$/

function isPlaceholder(text: string): boolean {
  return text.trim().toLowerCase() === 'none'
}

function parseSection(chunk: string): NoteSection {
  const [titleLine, ...bodyLines] = chunk.split('\n')
  let hasTask = false
  let hasBullet = false
  const items: string[] = []
  let paragraphLines: string[] = []

  const flushParagraph = (): void => {
    const paragraph = paragraphLines.join(' ').trim()
    if (paragraph && !isPlaceholder(paragraph)) items.push(paragraph)
    paragraphLines = []
  }

  for (const rawLine of bodyLines) {
    const line = rawLine.trim()
    const taskMatch = line.match(TASK_LINE)
    const bulletMatch = taskMatch ? null : line.match(BULLET_LINE)
    if (taskMatch || bulletMatch) {
      flushParagraph()
      if (taskMatch) hasTask = true
      else hasBullet = true
      const text = (taskMatch ?? bulletMatch)![1].trim()
      if (text && !isPlaceholder(text)) items.push(text)
    } else if (line === '') {
      flushParagraph()
    } else {
      paragraphLines.push(line)
    }
  }
  flushParagraph()

  const format: SectionFormat = hasTask ? 'tasks' : hasBullet ? 'bullets' : 'paragraph'
  return { title: titleLine.trim(), format, items }
}

export function parseNotesMarkdown(markdown: string): NoteData {
  // First chunk is the "# Notes — title" preamble, before any "## " heading.
  const chunks = markdown.split(/^## /m).slice(1)
  const sections = chunks
    .map(parseSection)
    .filter((section) => section.title.toLowerCase() !== WOVEN_SECTION_TITLE.toLowerCase())
  return { sections }
}

export function itemToMarkdown(format: SectionFormat, item: string): string {
  if (format === 'tasks') return `- [ ] ${item}`
  if (format === 'bullets') return `- ${item}`
  return item
}

export function sectionToMarkdown(section: NoteSection): string {
  const separator = section.format === 'paragraph' ? '\n\n' : '\n'
  const body = section.items.map((item) => itemToMarkdown(section.format, item)).join(separator)
  return body ? `## ${section.title}\n${body}` : `## ${section.title}`
}
