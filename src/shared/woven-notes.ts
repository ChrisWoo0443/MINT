import type { NoteSection } from './api-types'
import { parseNotesMarkdown } from './notes-markdown'

export const WOVEN_SECTION_TITLE = 'Your notes'

export interface WovenLine {
  text: string
  details: string[]
  stale: boolean
}

export interface WovenAnchor {
  text: string
  details: string[]
}

const LINE_MARKER = /^(?:-\s*\[[ xX]\]\s*|[-*]\s+|#+\s*)/

export function noteLinesFromText(text: string): string[] {
  return text
    .split('\n')
    .map((rawLine) => rawLine.trim().replace(LINE_MARKER, '').trim())
    .filter((line) => line !== '')
}

export function noteLinesToText(lines: string[]): string {
  return lines.join('\n')
}

export const MAX_NOTE_LINES = 100
export const MAX_NOTE_LINE_CHARS = 300

export function normalizeForMatch(line: string): string {
  return line
    .slice(0, MAX_NOTE_LINE_CHARS)
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.,;:!?]+$/, '')
}

export function parseWovenSection(notesMarkdown: string): WovenAnchor[] {
  const chunk = notesMarkdown
    .split(/^## /m)
    .slice(1)
    .find(
      (candidate) =>
        candidate.split('\n')[0].trim().toLowerCase() === WOVEN_SECTION_TITLE.toLowerCase()
    )
  if (chunk === undefined) return []

  const anchors: WovenAnchor[] = []
  for (const rawLine of chunk.split('\n').slice(1)) {
    const bullet = rawLine.match(/^(\s*)-\s+(.*)$/)
    if (!bullet) continue
    const text = bullet[2].trim()
    if (bullet[1] === '') anchors.push({ text, details: [] })
    else anchors[anchors.length - 1]?.details.push(text)
  }
  return anchors
}

export function mergeWovenNotes(
  userNotesText: string,
  notesMarkdown: string
): { lines: WovenLine[]; sections: NoteSection[] } {
  const userLines = noteLinesFromText(userNotesText)
  const anchors = parseWovenSection(notesMarkdown)
  const sections = parseNotesMarkdown(notesMarkdown).sections
  const anchorKeys = anchors.map((anchor) => normalizeForMatch(anchor.text))

  // Greedy exact matches in order; matchedAnchor[i] is the anchor index for user line i.
  const matchedAnchor: (number | null)[] = []
  let searchFrom = 0
  for (const userLine of userLines) {
    const found = anchorKeys.indexOf(normalizeForMatch(userLine), searchFrom)
    matchedAnchor.push(found === -1 ? null : found)
    if (found !== -1) searchFrom = found + 1
  }

  const lines: WovenLine[] = userLines.map((text) => ({ text, details: [], stale: false }))
  const matchedUserIndexes = matchedAnchor.flatMap((anchorIndex, userIndex) =>
    anchorIndex === null ? [] : [userIndex]
  )
  matchedUserIndexes.forEach((userIndex) => {
    lines[userIndex].details = [...anchors[matchedAnchor[userIndex]!].details]
  })

  // Gaps run between consecutive exact matches (with sentinels at both ends).
  const userBounds = [-1, ...matchedUserIndexes, userLines.length]
  const anchorBounds = [
    -1,
    ...matchedUserIndexes.map((userIndex) => matchedAnchor[userIndex]!),
    anchors.length
  ]
  for (let gap = 0; gap < userBounds.length - 1; gap++) {
    const userCount = userBounds[gap + 1] - userBounds[gap] - 1
    const anchorCount = anchorBounds[gap + 1] - anchorBounds[gap] - 1
    if (userCount === 0 || userCount !== anchorCount) continue
    for (let offset = 1; offset <= userCount; offset++) {
      const line = lines[userBounds[gap] + offset]
      line.details = [...anchors[anchorBounds[gap] + offset].details]
      line.stale = true
    }
  }

  return { lines, sections }
}

export function wovenToMarkdown(lines: WovenLine[]): string {
  if (lines.length === 0) return ''
  const body = lines.flatMap((line) => [
    `- ${line.text}${line.stale ? ' (out of date)' : ''}`,
    ...line.details.map((detail) => `  - ${detail}`)
  ])
  return [`## ${WOVEN_SECTION_TITLE}`, ...body].join('\n')
}
