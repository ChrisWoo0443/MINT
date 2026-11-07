import { describe, it, expect } from 'vitest'
import {
  askBudgetFor,
  buildAskContext,
  buildAskPrompt,
  parseCitations,
  selectMeetings,
  type MeetingDoc
} from '../src/main/services/ask-meetings'

function doc(id: string, overrides: Partial<MeetingDoc> = {}): MeetingDoc {
  return {
    id,
    title: `Meeting ${id}`,
    startedAt: `2026-01-${id.padStart(2, '0')}T10:00:00.000Z`,
    notes: '',
    myNotes: '',
    transcript: '',
    ...overrides
  }
}

describe('selectMeetings', () => {
  it('ranks title hits above transcript hits', () => {
    const transcriptHit = doc('1', { transcript: 'we discussed budget budget budget' })
    const titleHit = doc('2', { title: 'Budget review' })
    expect(selectMeetings('budget', [transcriptHit, titleHit])[0].id).toBe('2')
  })

  it('ignores stopwords and short words', () => {
    const docs = [doc('1', { transcript: 'the and was it' }), doc('2', { transcript: 'pricing' })]
    expect(selectMeetings('the and was it pricing', docs).map((d) => d.id)).toEqual(['2'])
  })

  it('returns 10 most recent when nothing matches', () => {
    const docs = Array.from({ length: 12 }, (_, i) => doc(String(i + 1)))
    const result = selectMeetings('zzzzzz', docs)
    expect(result).toHaveLength(10)
    expect(result[0].id).toBe('12')
  })

  it('caps scored results at 15', () => {
    const docs = Array.from({ length: 20 }, (_, i) => doc(String(i + 1), { notes: 'roadmap' }))
    expect(selectMeetings('roadmap', docs)).toHaveLength(15)
  })
})

describe('buildAskContext', () => {
  it("includes every selected meeting's notes before any transcript", () => {
    const docs = ['1', '2', '3'].map((id) =>
      doc(id, { title: `Title${id}`, notes: `notes ${id}`, transcript: 'x'.repeat(5000) })
    )
    const budget = 6000
    const { context, included } = buildAskContext(docs, budget)
    expect(included).toHaveLength(3)
    for (const id of ['1', '2', '3']) {
      expect(context).toContain(`Title${id}`)
      expect(context).toContain(`notes ${id}`)
    }
    expect(context.match(/x/g)!.length).toBeLessThan(15000)
    expect(context.length).toBeLessThanOrEqual(budget + 1000)
  })

  it('context blocks are numbered [1]..[n] with dates', () => {
    const { context } = buildAskContext([doc('1'), doc('2')], 10_000)
    expect(context).toContain('[1]')
    expect(context).toContain('[2]')
    expect(context).toContain('2026-01-01')
  })
})

describe('parseCitations', () => {
  it('dedupes and drops out-of-range', () => {
    expect(parseCitations('a [2] b [2] [9]', 3)).toEqual([2])
  })
})

describe('buildAskPrompt', () => {
  it('includes at most last 10 history messages', () => {
    const history = Array.from({ length: 14 }, (_, i) => ({
      role: 'user' as const,
      content: `msg-${i}`
    }))
    const { user } = buildAskPrompt('q?', 'ctx', history)
    expect(user).not.toContain('msg-3')
    expect(user).toContain('msg-4')
    expect(user).toContain('msg-13')
  })
})

describe('askBudgetFor', () => {
  it('ollama is 12000', () => {
    expect(askBudgetFor('ollama')).toBe(12_000)
    expect(askBudgetFor('custom')).toBe(12_000)
    expect(askBudgetFor('openai')).toBe(120_000)
  })
})
