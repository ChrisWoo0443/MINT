import type { NoteTemplate, SectionFormat } from '../../shared/api-types'
import { parseNotesMarkdown } from '../../shared/notes-markdown'
import {
  MAX_NOTE_LINES,
  MAX_NOTE_LINE_CHARS,
  WOVEN_SECTION_TITLE,
  noteLinesFromText,
  parseWovenSection
} from '../../shared/woven-notes'

const WOVEN_INSTRUCTIONS = `

The user took their own notes during the meeting. Begin with a "## ${WOVEN_SECTION_TITLE}" section. For each of the user's note lines, in the given order, write "- " followed by the line exactly as written. Under it, write 1-3 indented "  - " detail lines taken from the transcript, or exactly "  - Not discussed in the meeting". Never reword, merge, reorder, skip or add note lines. Then write the template sections below, without repeating details already given under the user's notes.`

const WOVEN_SECTION_LINE = `## ${WOVEN_SECTION_TITLE}: each of the user's note lines exactly as written, with indented details from the transcript`

const FORMAT_RULES: Record<SectionFormat, string> = {
  paragraph: 'prose paragraphs',
  bullets: 'one "- " bullet per item',
  tasks:
    'one "- [ ] task — assignee (due: date)" line per item; include assignee and due date only if explicitly stated'
}

export function buildNotesPrompt(
  template: NoteTemplate,
  input: { title: string; startedAt: string; transcript: string; userNotes: string }
): { system: string; user: string } {
  const formatLines = (Object.keys(FORMAT_RULES) as SectionFormat[]).map(
    (format) => `- ${format}: ${FORMAT_RULES[format]}`
  )

  const noteLines = noteLinesFromText(input.userNotes)
    .slice(0, MAX_NOTE_LINES)
    .map((line) => line.slice(0, MAX_NOTE_LINE_CHARS))

  const sectionLines = [
    ...(noteLines.length ? [WOVEN_SECTION_LINE] : []),
    ...template.sections.map(
      (section) => `## ${section.title} (${section.format}): ${section.description}`
    )
  ]

  const system = `You are a meeting notes assistant. Analyze the meeting transcript and write structured notes in Markdown.

${template.instructions}${noteLines.length ? WOVEN_INSTRUCTIONS : ''}

Write exactly these sections, in this order, each starting with its "## " heading:
${sectionLines.join('\n')}

Format rules:
${formatLines.join('\n')}

Guidelines:
- Only include information explicitly stated in the transcript. Do not speculate or fill in details that were not said.
- Never infer an assignee or due date.
- Do not pad. If a section has nothing to report, leave it empty.
- Return only Markdown, starting with the first "## " heading. No code fences, no preamble.`

  const userNotesBlock = noteLines.length
    ? `\n\nThe user's note lines:\n${noteLines.join('\n')}`
    : ''

  const user = `Meeting: ${input.title}\nStarted: ${input.startedAt}${userNotesBlock}\n\nTranscript:\n${input.transcript}`

  return { system, user }
}

export function cleanNotesMarkdown(raw: string): string {
  const unfenced = raw.replace(/^\s*```[a-z]*\s*\n?/i, '').replace(/\n?```\s*$/, '')
  const firstHeading = unfenced.search(/^## /m)
  return (firstHeading >= 0 ? unfenced.slice(firstHeading) : unfenced).trim()
}

export function assertUsableNotes(markdown: string): void {
  const hasContent =
    parseNotesMarkdown(markdown).sections.length > 0 || parseWovenSection(markdown).length > 0
  if (!markdown.trim() || !hasContent) {
    throw new Error('The model returned no notes. Try again or pick a different model.')
  }
}
