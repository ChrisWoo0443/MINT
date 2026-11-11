import type { NoteSection } from './api-types'
import { WOVEN_SECTION_TITLE, parseNotesMarkdown } from './notes-markdown'

export { WOVEN_SECTION_TITLE }

export interface WovenLine {
  text: string
  details: string[]
  stale: boolean
}

export interface WovenAnchor {
  text: string
  details: string[]
}

const LINE_MARKER = /^(?:-\s*\[[ xX]\]\s*|[-*]\s+|#+\s+)/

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

// Decoration is stripped before the cap so a model wrapping a capped line in ** or quotes still matches.
export function normalizeForMatch(line: string): string {
  return line
    .replace(/[*_`]/g, '')
    .trim()
    .replace(/^["'“”‘’]+|["'“”‘’]+$/g, '')
    .slice(0, MAX_NOTE_LINE_CHARS)
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.,;:!?"'“”‘’]+$/, '')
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
  for (const rawLine of chunk.split(/\r?\n/).slice(1)) {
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
  const userKeys = userLines.map(normalizeForMatch)
  const anchorKeys = anchors.map((anchor) => normalizeForMatch(anchor.text))

  // Exact matches are the longest common subsequence of the keys, so a moved or new line
  // never steals another line's details. commonFrom[u][a] is the LCS length of userKeys[u..]
  // and anchorKeys[a..]; matchedAnchor[u] is the anchor index for user line u.
  const commonFrom = Array.from({ length: userKeys.length + 1 }, () =>
    new Array<number>(anchorKeys.length + 1).fill(0)
  )
  for (let userIndex = userKeys.length - 1; userIndex >= 0; userIndex--) {
    for (let anchorIndex = anchorKeys.length - 1; anchorIndex >= 0; anchorIndex--) {
      commonFrom[userIndex][anchorIndex] =
        userKeys[userIndex] === anchorKeys[anchorIndex]
          ? commonFrom[userIndex + 1][anchorIndex + 1] + 1
          : Math.max(commonFrom[userIndex + 1][anchorIndex], commonFrom[userIndex][anchorIndex + 1])
    }
  }
  const matchedAnchor: (number | null)[] = userKeys.map(() => null)
  let userIndex = 0
  let anchorIndex = 0
  while (userIndex < userKeys.length && anchorIndex < anchorKeys.length) {
    if (userKeys[userIndex] === anchorKeys[anchorIndex]) {
      matchedAnchor[userIndex++] = anchorIndex++
    } else if (commonFrom[userIndex + 1][anchorIndex] >= commonFrom[userIndex][anchorIndex + 1]) {
      userIndex++
    } else {
      anchorIndex++
    }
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
