import type { TranscriptEntryData } from '../../shared/api-types'
import { WOVEN_SECTION_TITLE, mergeWovenNotes, wovenToMarkdown } from '../../shared/woven-notes'

interface ExportInput {
  title: string
  startedAt: string
  myNotes: string
  notesMarkdown: string
  transcript?: TranscriptEntryData[]
}

function formatTimestamp(seconds: number): string {
  const total = Math.floor(seconds)
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

export function buildExportMarkdown(input: ExportInput): string {
  const parts = [`# ${input.title}`, new Date(input.startedAt).toLocaleString()]
  const wovenNotes = wovenToMarkdown(mergeWovenNotes(input.myNotes, input.notesMarkdown).lines)
  if (wovenNotes) parts.push(wovenNotes)
  const aiNotes = input.notesMarkdown
    .replace(/^# Notes — .*\n?/, '')
    .split(/^(?=## )/m)
    .filter(
      (chunk) =>
        chunk.split('\n')[0].trim().toLowerCase() !== `## ${WOVEN_SECTION_TITLE}`.toLowerCase()
    )
    .join('')
    .trim()
  if (aiNotes) parts.push(aiNotes)
  if (input.transcript) {
    const lines = input.transcript.map(
      (entry) =>
        `[${formatTimestamp(entry.timestampStart)}] **${entry.speaker ?? 'Unknown'}**: ${entry.content}`
    )
    parts.push(`## Transcript\n\n${lines.join('\n\n')}`)
  }
  return parts.join('\n\n') + '\n'
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function inline(text: string): string {
  return escapeHtml(text).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
}

// Handles only the subset we produce; anything else becomes an escaped paragraph.
export function markdownToHtml(markdown: string): string {
  const html: string[] = []
  let paragraph: string[] = []
  let inList = false
  const flushParagraph = (): void => {
    if (paragraph.length) html.push(`<p>${paragraph.map(inline).join('<br>')}</p>`)
    paragraph = []
  }
  let inNested = false
  let parentOpen = false
  const closeParent = (): void => {
    if (inNested) html.push('</ul>')
    if (parentOpen) html.push('</li>')
    inNested = false
    parentOpen = false
  }
  const closeList = (): void => {
    closeParent()
    if (inList) html.push('</ul>')
    inList = false
  }
  const listItem = (content: string): string => {
    const task = /^\[([ x])\] (.*)$/.exec(content)
    return task
      ? `<input type="checkbox" disabled${task[1] === 'x' ? ' checked' : ''}> ${inline(task[2])}`
      : inline(content)
  }
  for (const line of markdown.split('\n')) {
    const heading = /^(#{1,3}) (.*)$/.exec(line)
    const bullet = /^(\s*)- (.*)$/.exec(line)
    if (heading) {
      flushParagraph()
      closeList()
      html.push(`<h${heading[1].length}>${inline(heading[2])}</h${heading[1].length}>`)
    } else if (bullet) {
      flushParagraph()
      if (!inList) html.push('<ul>')
      inList = true
      if (bullet[1] !== '' && parentOpen) {
        // ponytail: one nesting level; deeper indents render as level two
        if (!inNested) html.push('<ul>')
        inNested = true
        html.push(`<li>${listItem(bullet[2])}</li>`)
      } else {
        closeParent()
        html.push(`<li>${listItem(bullet[2])}`)
        parentOpen = true
      }
    } else if (line.trim() === '') {
      flushParagraph()
      closeList()
    } else {
      closeList()
      paragraph.push(line)
    }
  }
  flushParagraph()
  closeList()
  return html.join('')
}
