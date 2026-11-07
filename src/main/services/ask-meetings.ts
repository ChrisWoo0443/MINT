import type { AiProvider, ChatMessage } from '../../shared/api-types'

export interface MeetingDoc {
  id: string
  title: string
  startedAt: string
  notes: string
  myNotes: string
  transcript: string
}

const SMALL_CONTEXT_PROVIDERS: AiProvider[] = ['ollama', 'custom']
const MAX_SCORED_MEETINGS = 15
const FALLBACK_RECENT_MEETINGS = 10
const MAX_HISTORY_MESSAGES = 10
const TITLE_HIT_WEIGHT = 5
const STOPWORDS = new Set([
  'the',
  'and',
  'was',
  'were',
  'what',
  'when',
  'who',
  'how',
  'why',
  'did',
  'does',
  'for',
  'with',
  'about',
  'that',
  'this',
  'there',
  'they',
  'them',
  'from',
  'have',
  'has',
  'had',
  'are',
  'you',
  'our',
  'their',
  'which',
  'said',
  'say',
  'any',
  'all',
  'can',
  'could',
  'would',
  'should',
  'tell',
  'meeting',
  'meetings',
  'last',
  'week',
  'discussed',
  'talk',
  'talked'
])

export function askBudgetFor(provider: AiProvider): number {
  return SMALL_CONTEXT_PROVIDERS.includes(provider) ? 12_000 : 120_000
}

function keywordsOf(text: string): string[] {
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []
  return [...new Set(words.filter((word) => word.length >= 3 && !STOPWORDS.has(word)))]
}

function countOccurrences(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1
}

// ponytail: keyword scoring, upgrade to embeddings if recall proves weak
export function selectMeetings(searchText: string, docs: MeetingDoc[]): MeetingDoc[] {
  const keywords = keywordsOf(searchText)
  const newestFirst = [...docs].sort((a, b) => b.startedAt.localeCompare(a.startedAt))
  const scored = newestFirst
    .map((doc) => {
      const title = doc.title.toLowerCase()
      const body = `${doc.notes}\n${doc.myNotes}\n${doc.transcript}`.toLowerCase()
      const score = keywords.reduce(
        (total, word) =>
          total +
          (title.includes(word) ? TITLE_HIT_WEIGHT : 0) +
          Math.min(countOccurrences(body, word), 5),
        0
      )
      return { doc, score }
    })
    .filter((entry) => entry.score > 0)
  if (scored.length === 0) return newestFirst.slice(0, FALLBACK_RECENT_MEETINGS)
  // stable sort keeps recency order for ties
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_SCORED_MEETINGS)
    .map((entry) => entry.doc)
}

export function buildAskContext(
  docs: MeetingDoc[],
  budgetChars: number
): { context: string; included: MeetingDoc[] } {
  const notesCapPerMeeting = Math.floor(budgetChars / Math.max(docs.length, 1))
  const heads = docs.map((doc, index) => {
    const notes = doc.notes.replace(/^# Notes[^\n]*\n+/, '').trim()
    const body = [
      doc.myNotes.trim() && `My notes:\n${doc.myNotes.trim()}`,
      notes && `AI notes:\n${notes}`
    ]
      .filter(Boolean)
      .join('\n\n')
      .slice(0, notesCapPerMeeting)
    return `[${index + 1}] "${doc.title}" (${doc.startedAt.slice(0, 10)})\n${body}`
  })
  let remaining = budgetChars - heads.reduce((total, head) => total + head.length, 0)
  const blocks = heads.map((head, index) => {
    const transcript = docs[index].transcript.trim()
    if (!transcript || remaining <= 0) return head
    const excerpt = transcript.slice(0, remaining)
    remaining -= excerpt.length
    return `${head}\n\nTranscript:\n${excerpt}`
  })
  return { context: blocks.join('\n\n---\n\n'), included: docs }
}

export function buildAskPrompt(
  question: string,
  context: string,
  history: ChatMessage[]
): { system: string; user: string } {
  const system =
    "You answer questions about the user's meetings using only the numbered meetings provided. " +
    'If the answer is not in them, say so. Cite meetings inline as [1], [2] matching the numbers. ' +
    'Be concise.'
  const priorTurns = history
    .slice(-MAX_HISTORY_MESSAGES)
    .map((message) => `${message.role === 'user' ? 'User' : 'Assistant'}: ${message.content}`)
    .join('\n')
  const user = [
    `Meetings:\n${context}`,
    priorTurns && `Conversation so far:\n${priorTurns}`,
    `Question: ${question}`
  ]
    .filter(Boolean)
    .join('\n\n')
  return { system, user }
}

export function parseCitations(answer: string, includedCount: number): number[] {
  const cited = [...answer.matchAll(/\[(\d+)\]/g)].map((match) => Number(match[1]))
  return [...new Set(cited)].filter((n) => n >= 1 && n <= includedCount)
}
