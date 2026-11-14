import type { AskSource } from '../../../shared/api-types'

export type AnswerBlock =
  | { kind: 'paragraph'; text: string }
  | { kind: 'heading'; text: string }
  | { kind: 'list'; ordered: boolean; items: string[] }
  | { kind: 'card'; title: string; ordered: boolean; items: string[] }

const HEADING = /^(?:#{1,6}\s+(.+?)|\*\*([^*]+)\*\*:?)\s*$/
const BULLET = /^\s*[-*•]\s+(.*)$/
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/

/** Reads the light markdown models answer with. A heading directly over a list becomes a card. */
export function parseAnswer(text: string): AnswerBlock[] {
  const blocks: AnswerBlock[] = []
  let open: AnswerBlock | null = null
  for (const line of text.split('\n')) {
    const heading = line.match(HEADING)
    const bullet = line.match(BULLET)
    const numbered = bullet ? null : line.match(NUMBERED)
    const item = bullet ?? numbered
    if (!line.trim()) {
      open = null
    } else if (heading) {
      open = { kind: 'heading', text: heading[1] ?? heading[2] }
      blocks.push(open)
    } else if (item) {
      const ordered = Boolean(numbered)
      const previous = blocks[blocks.length - 1]
      if ((open?.kind === 'list' || open?.kind === 'card') && open.ordered === ordered) {
        open.items.push(item[1])
      } else if (previous?.kind === 'heading') {
        open = { kind: 'card', title: previous.text, ordered, items: [item[1]] }
        blocks[blocks.length - 1] = open
      } else {
        open = { kind: 'list', ordered, items: [item[1]] }
        blocks.push(open)
      }
    } else if (open && (open.kind === 'list' || open.kind === 'card') && /^\s/.test(line)) {
      open.items[open.items.length - 1] += ` ${line.trim()}`
    } else if (open?.kind === 'paragraph') {
      open.text += ` ${line.trim()}`
    } else {
      open = { kind: 'paragraph', text: line.trim() }
      blocks.push(open)
    }
  }
  return blocks
}

/**
 * Maps each [n] in an answer to its 1-based place in the source list. Older chats did
 * not store the number, so fall back to first appearance when the counts line up.
 */
export function citationNumbers(answer: string, sources: AskSource[]): Map<number, number> {
  if (sources.some((source) => source.citation !== undefined)) {
    return new Map(sources.map((source, index) => [source.citation ?? -1, index + 1]))
  }
  const seen = [...new Set([...answer.matchAll(/\[(\d+)\]/g)].map((match) => Number(match[1])))]
  if (seen.length !== sources.length) return new Map()
  return new Map(seen.map((citation, index) => [citation, index + 1]))
}
