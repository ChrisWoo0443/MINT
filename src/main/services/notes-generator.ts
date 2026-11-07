import type { NoteTemplate, SectionFormat } from '../../shared/api-types'
import { parseNotesMarkdown } from '../../shared/notes-markdown'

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
  const sectionLines = template.sections.map(
    (section) => `## ${section.title} (${section.format}): ${section.description}`
  )
  const formatLines = (Object.keys(FORMAT_RULES) as SectionFormat[]).map(
    (format) => `- ${format}: ${FORMAT_RULES[format]}`
  )

  const system = `You are a meeting notes assistant. Analyze the meeting transcript and write structured notes in Markdown.

${template.instructions}

Write exactly these sections, in this order, each starting with its "## " heading:
${sectionLines.join('\n')}

Format rules:
${formatLines.join('\n')}

Guidelines:
- Only include information explicitly stated in the transcript. Do not speculate or fill in details that were not said.
- Never infer an assignee or due date.
- Do not pad. If a section has nothing to report, leave it empty.
- Return only Markdown, starting with the first "## " heading. No code fences, no preamble.`

  const userNotesBlock = input.userNotes.trim()
    ? `\n\nThe user's own notes — treat these as signals of what mattered; cover them. Do not copy them verbatim:\n${input.userNotes.trim()}`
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
  if (!markdown.trim() || parseNotesMarkdown(markdown).sections.length === 0) {
    throw new Error('The model returned no notes. Try again or pick a different model.')
  }
}
