import { noteLinesFromText, type WovenLine } from '../../../shared/woven-notes'

export interface LineEdit {
  lines: string[]
  focus: { index: number; caret: number }
}

export function splitLine(lines: string[], index: number, caret: number): LineEdit {
  const line = lines[index]
  return {
    lines: [
      ...lines.slice(0, index),
      line.slice(0, caret),
      line.slice(caret),
      ...lines.slice(index + 1)
    ],
    focus: { index: index + 1, caret: 0 }
  }
}

export function mergeWithPrevious(lines: string[], index: number): LineEdit {
  if (index === 0) return { lines, focus: { index: 0, caret: 0 } }
  const previous = lines[index - 1]
  return {
    lines: [...lines.slice(0, index - 1), previous + lines[index], ...lines.slice(index + 1)],
    focus: { index: index - 1, caret: previous.length }
  }
}

export function pasteLines(
  lines: string[],
  index: number,
  caret: number,
  pasted: string
): LineEdit {
  const line = lines[index]
  const pastedLines = pasted.split(/\r?\n/)
  const lastPasted = pastedLines[pastedLines.length - 1]
  pastedLines[0] = line.slice(0, caret) + pastedLines[0]
  pastedLines[pastedLines.length - 1] += line.slice(caret)
  return {
    lines: [...lines.slice(0, index), ...pastedLines, ...lines.slice(index + 1)],
    focus: {
      index: index + pastedLines.length - 1,
      caret: lastPasted.length + (pastedLines.length === 1 ? caret : 0)
    }
  }
}

export function appendLines(lines: string[], newLines: string[]): LineEdit {
  const kept = [...lines]
  while (kept.length > 0 && kept[kept.length - 1].trim() === '') kept.pop()
  const appended = [...kept, ...noteLinesFromText(newLines.join('\n'))]
  const lastIndex = Math.max(appended.length - 1, 0)
  return { lines: appended, focus: { index: lastIndex, caret: appended[lastIndex]?.length ?? 0 } }
}

// mergeWovenNotes skips blank lines, so the k-th non-blank editor line owns woven[k].
export function wovenForLines(lines: string[], woven: WovenLine[]): (WovenLine | null)[] {
  let wovenIndex = 0
  return lines.map((line) =>
    noteLinesFromText(line).length === 0 ? null : (woven[wovenIndex++] ?? null)
  )
}
