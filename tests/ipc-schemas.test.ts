import { describe, it, expect } from 'vitest'
import {
  MeetingIdSchema,
  StoragePathSchema,
  ShellPathSchema,
  ExternalUrlSchema,
  OllamaUrlSchema,
  WhisperModelSchema,
  RecordingStartArgsSchema,
  GenerateNotesArgsSchema,
  AiConfigSchema,
  TagsArraySchema,
  SetMeetingTagsArgsSchema,
  ConfirmDialogArgsSchema,
  MeetingMenuArgsSchema,
  RenameChatArgsSchema,
  ChatMenuArgsSchema
} from '../src/main/ipc-schemas'

describe('MeetingIdSchema', () => {
  it('MeetingIdSchema rejects path traversal', () => {
    for (const badId of ['../x', 'a/b', '..', 'a\\b']) {
      expect(() => MeetingIdSchema.parse(badId)).toThrow()
    }
  })

  it('MeetingIdSchema accepts createMeeting ids', () => {
    const id = '2026-11-06T23-21-14_weekly-sync'
    expect(MeetingIdSchema.parse(id)).toBe(id)
  })

  it('accepts non-empty string', () => {
    expect(MeetingIdSchema.parse('abc-123')).toBe('abc-123')
  })

  it('rejects empty string', () => {
    expect(() => MeetingIdSchema.parse('')).toThrow()
  })

  it('rejects non-string', () => {
    expect(() => MeetingIdSchema.parse(42)).toThrow()
    expect(() => MeetingIdSchema.parse(null)).toThrow()
    expect(() => MeetingIdSchema.parse(undefined)).toThrow()
  })

  it('rejects strings longer than 256 chars', () => {
    expect(() => MeetingIdSchema.parse('x'.repeat(257))).toThrow()
  })
})

describe('StoragePathSchema', () => {
  it('accepts absolute path', () => {
    expect(StoragePathSchema.parse('/Users/alice/MINT')).toBe('/Users/alice/MINT')
  })

  it('rejects empty string', () => {
    expect(() => StoragePathSchema.parse('')).toThrow()
  })

  it('rejects non-string', () => {
    expect(() => StoragePathSchema.parse(42)).toThrow()
  })
})

describe('ShellPathSchema', () => {
  it('accepts a path string', () => {
    expect(ShellPathSchema.parse('/Applications/Foo.app')).toBe('/Applications/Foo.app')
  })

  it('rejects empty string', () => {
    expect(() => ShellPathSchema.parse('')).toThrow()
  })
})

describe('ExternalUrlSchema', () => {
  it('accepts https url', () => {
    expect(ExternalUrlSchema.parse('https://example.com/x')).toBe('https://example.com/x')
  })

  it('accepts http url', () => {
    expect(ExternalUrlSchema.parse('http://example.com')).toBe('http://example.com')
  })

  it('rejects javascript: url', () => {
    expect(() => ExternalUrlSchema.parse('javascript:alert(1)')).toThrow()
  })

  it('rejects file: url', () => {
    expect(() => ExternalUrlSchema.parse('file:///etc/passwd')).toThrow()
  })

  it('rejects malformed url', () => {
    expect(() => ExternalUrlSchema.parse('not a url')).toThrow()
    expect(() => ExternalUrlSchema.parse('')).toThrow()
  })
})

describe('OllamaUrlSchema', () => {
  it('accepts http localhost', () => {
    expect(OllamaUrlSchema.parse('http://localhost:11434')).toBe('http://localhost:11434')
  })

  it('accepts http 127.0.0.1', () => {
    expect(OllamaUrlSchema.parse('http://127.0.0.1:11434')).toBe('http://127.0.0.1:11434')
  })

  it('rejects non-loopback host', () => {
    expect(() => OllamaUrlSchema.parse('http://evil.example.com')).toThrow()
  })

  it('rejects javascript: url', () => {
    expect(() => OllamaUrlSchema.parse('javascript:alert(1)')).toThrow()
  })
})

describe('WhisperModelSchema', () => {
  it('accepts each known model name', () => {
    for (const name of ['tiny.en', 'base.en', 'small.en', 'medium.en']) {
      expect(WhisperModelSchema.parse(name)).toBe(name)
    }
  })

  it('rejects unknown model name', () => {
    expect(() => WhisperModelSchema.parse('gpt-4')).toThrow()
  })
})

describe('RecordingStartArgsSchema', () => {
  it('accepts minimal valid input', () => {
    const args = { title: 'Team sync', userName: 'Chris' }
    expect(RecordingStartArgsSchema.parse(args)).toMatchObject(args)
  })

  it('accepts full input with optional fields', () => {
    const args = {
      title: 'Team sync',
      userName: 'Chris',
      micDeviceId: 'abc',
      deepgramApiKey: 'k',
      transcriptionProvider: 'local' as const,
      whisperModel: 'small.en' as const
    }
    expect(RecordingStartArgsSchema.parse(args)).toMatchObject(args)
  })

  it('RecordingStartArgsSchema no longer requires notes provider fields', () => {
    expect(RecordingStartArgsSchema.parse({ title: 't', userName: 'u' })).toEqual({
      title: 't',
      userName: 'u'
    })
  })

  it('rejects missing title', () => {
    expect(() => RecordingStartArgsSchema.parse({ userName: 'Chris' })).toThrow()
  })
})

describe('AiConfigSchema', () => {
  it('custom baseUrl rules', () => {
    const parseCustom = (baseUrl: string): unknown =>
      AiConfigSchema.safeParse({ provider: 'custom', baseUrl, model: 'm' }).success
    expect(parseCustom('http://localhost:1234/v1')).toBe(true)
    expect(parseCustom('https://api.groq.com/openai/v1')).toBe(true)
    expect(parseCustom('http://127.0.0.1:1234/v1')).toBe(true)
    expect(parseCustom('http://192.168.1.5/v1')).toBe(false)
    expect(parseCustom('file:///etc')).toBe(false)
  })

  it('keeps ollama localhost-only', () => {
    expect(
      AiConfigSchema.safeParse({ provider: 'ollama', baseUrl: 'http://localhost:11434' }).success
    ).toBe(true)
    expect(
      AiConfigSchema.safeParse({ provider: 'ollama', baseUrl: 'http://example.com' }).success
    ).toBe(false)
    expect(
      AiConfigSchema.safeParse({ provider: 'ollama', baseUrl: 'http://evil.example.com' }).success
    ).toBe(false)
  })

  it('rejects unknown provider and accepts a bare openai config', () => {
    expect(AiConfigSchema.safeParse({ provider: 'bogus' }).success).toBe(false)
    expect(AiConfigSchema.safeParse({ provider: 'openai', apiKey: 'k' }).success).toBe(true)
  })
})

describe('GenerateNotesArgsSchema', () => {
  const ai = { provider: 'openai', apiKey: 'k' }

  it('accepts minimal input', () => {
    expect(
      GenerateNotesArgsSchema.parse({ meetingId: 'm1', templateId: 'general', ai }).meetingId
    ).toBe('m1')
  })

  it('rejects empty meetingId', () => {
    expect(() =>
      GenerateNotesArgsSchema.parse({ meetingId: '', templateId: 'general', ai })
    ).toThrow()
  })

  it('requires templateId and ai', () => {
    expect(() => GenerateNotesArgsSchema.parse({ meetingId: 'm1', ai })).toThrow()
    expect(() =>
      GenerateNotesArgsSchema.parse({ meetingId: 'm1', templateId: 'general' })
    ).toThrow()
  })

  it('rejects a non-localhost ollama baseUrl in ai (SSRF guard)', () => {
    expect(() =>
      GenerateNotesArgsSchema.parse({
        meetingId: 'm1',
        templateId: 'general',
        ai: { provider: 'ollama', baseUrl: 'http://169.254.169.254' }
      })
    ).toThrow()
  })
})

describe('TagsArraySchema', () => {
  it('accepts valid tag array', () => {
    const tags = [{ id: 't1', name: 'Urgent', color: '#ff0000' }]
    expect(TagsArraySchema.parse(tags)).toEqual(tags)
  })

  it('rejects missing color', () => {
    expect(() => TagsArraySchema.parse([{ id: 't1', name: 'Urgent' }])).toThrow()
  })

  it('rejects non-array input', () => {
    expect(() => TagsArraySchema.parse('not an array')).toThrow()
  })
})

describe('SetMeetingTagsArgsSchema', () => {
  it('accepts tuple of meetingId and tag ids', () => {
    const parsed = SetMeetingTagsArgsSchema.parse(['m1', ['t1', 't2']])
    expect(parsed).toEqual(['m1', ['t1', 't2']])
  })

  it('rejects when tag ids missing', () => {
    expect(() => SetMeetingTagsArgsSchema.parse(['m1'])).toThrow()
  })
})

describe('OllamaUrlSchema — regression: pre-hardening vulnerability', () => {
  const attackerUrls = [
    'http://evil.example.com',
    'https://169.254.169.254/latest/meta-data', // AWS IMDS
    'file:///etc/passwd',
    'javascript:alert(1)',
    'http://localhost.evil.com'
  ]

  for (const url of attackerUrls) {
    it(`rejects ${url}`, () => {
      expect(() => OllamaUrlSchema.parse(url)).toThrow()
    })
  }
})

describe('ConfirmDialogArgsSchema', () => {
  const validArgs = {
    message: 'Delete "Planning sync"?',
    detail: 'Its transcript and notes will be permanently deleted.',
    confirmLabel: 'Delete Meeting'
  }

  it('accepts message, detail and confirm label', () => {
    expect(ConfirmDialogArgsSchema.parse(validArgs)).toEqual(validArgs)
  })

  it('rejects an empty confirm label', () => {
    expect(() => ConfirmDialogArgsSchema.parse({ ...validArgs, confirmLabel: '' })).toThrow()
  })

  it('rejects a missing message', () => {
    expect(() => ConfirmDialogArgsSchema.parse({ ...validArgs, message: undefined })).toThrow()
  })
})

describe('MeetingMenuArgsSchema', () => {
  const valid = {
    meetingId: '2026-11-06T23-21-14_weekly-sync',
    tags: [{ id: 't1', name: 'Product', selected: true }],
    sections: [{ id: 's1', name: 'Hiring', selected: false }]
  }

  it('accepts a valid payload', () => {
    expect(MeetingMenuArgsSchema.parse(valid)).toEqual(valid)
  })

  it('rejects a non-boolean selected', () => {
    const bad = { ...valid, tags: [{ id: 't1', name: 'Product', selected: 'yes' }] }
    expect(() => MeetingMenuArgsSchema.parse(bad)).toThrow()
  })

  it('rejects more than 1000 tags', () => {
    const tags = Array.from({ length: 1001 }, (_, i) => ({
      id: `t${i}`,
      name: 'x',
      selected: false
    }))
    expect(() => MeetingMenuArgsSchema.parse({ ...valid, tags })).toThrow()
  })

  it('rejects an invalid meetingId', () => {
    expect(() => MeetingMenuArgsSchema.parse({ ...valid, meetingId: '../x' })).toThrow()
  })

  it('accepts an optional whole-pixel position for menus opened from a button', () => {
    const placed = { ...valid, position: { x: 240, y: 118 } }
    expect(MeetingMenuArgsSchema.parse(placed)).toEqual(placed)
    expect(() => MeetingMenuArgsSchema.parse({ ...valid, position: { x: -1, y: 4 } })).toThrow()
    expect(() => MeetingMenuArgsSchema.parse({ ...valid, position: { x: 1.5, y: 4 } })).toThrow()
  })
})

describe('ChatMenuArgsSchema', () => {
  it('accepts no position or a whole-pixel one', () => {
    expect(ChatMenuArgsSchema.parse({})).toEqual({})
    expect(ChatMenuArgsSchema.parse({ position: { x: 10, y: 20 } })).toEqual({
      position: { x: 10, y: 20 }
    })
    expect(() => ChatMenuArgsSchema.parse({ position: { x: 'a', y: 20 } })).toThrow()
  })
})

describe('RenameChatArgsSchema', () => {
  it('accepts a chat id and a trimmed title', () => {
    expect(RenameChatArgsSchema.parse(['chat-1', '  Budget  '])).toEqual(['chat-1', 'Budget'])
  })

  it('rejects blank titles, long titles and bad ids', () => {
    expect(() => RenameChatArgsSchema.parse(['chat-1', '   '])).toThrow()
    expect(() => RenameChatArgsSchema.parse(['chat-1', 'x'.repeat(201)])).toThrow()
    expect(() => RenameChatArgsSchema.parse(['../chats', 'Budget'])).toThrow()
  })
})
