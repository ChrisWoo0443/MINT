import { z } from 'zod'

// Max sizes guard against accidental memory pressure / DoS from a bad renderer.
const MAX_ID_LEN = 256
const MAX_PATH_LEN = 4096
const MAX_NAME_LEN = 1024

// Folder-name format from createMeeting; rejects separators and dots (path traversal).
export const MeetingIdSchema = z
  .string()
  .min(1)
  .max(MAX_ID_LEN)
  .regex(/^[A-Za-z0-9_-]+$/)
const MenuChoiceItemSchema = z.object({
  id: z.string().min(1).max(200),
  name: z.string().max(200),
  selected: z.boolean()
})
// Where a menu opened from a ⋯ button appears, in window pixels; right-clicks omit it.
const MenuPositionSchema = z.object({
  x: z.number().int().min(0).max(100_000),
  y: z.number().int().min(0).max(100_000)
})
export const MeetingMenuArgsSchema = z.object({
  meetingId: MeetingIdSchema,
  tags: z.array(MenuChoiceItemSchema).max(1000),
  sections: z.array(MenuChoiceItemSchema).max(1000),
  position: MenuPositionSchema.optional()
})
export const ChatMenuArgsSchema = z.object({ position: MenuPositionSchema.optional() })
export const StoragePathSchema = z.string().min(1).max(MAX_PATH_LEN)
export const ShellPathSchema = z.string().min(1).max(MAX_PATH_LEN)
export const MeetingTitleSchema = z.string().min(1).max(MAX_NAME_LEN)

export const ExternalUrlSchema = z
  .string()
  .min(1)
  .max(MAX_PATH_LEN)
  .refine(
    (value) => {
      try {
        const parsed = new URL(value)
        return parsed.protocol === 'http:' || parsed.protocol === 'https:'
      } catch {
        return false
      }
    },
    { message: 'URL must be http(s)' }
  )

export const OllamaUrlSchema = z
  .string()
  .min(1)
  .max(MAX_PATH_LEN)
  .refine(
    (value) => {
      try {
        const parsed = new URL(value)
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false
        return parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'
      } catch {
        return false
      }
    },
    { message: 'Ollama URL must point to localhost' }
  )

export const WhisperModelSchema = z.enum(['tiny.en', 'base.en', 'small.en', 'medium.en'])

const ApiKeySchema = z.string().min(1).max(512)

export const RecordingStartArgsSchema = z.object({
  title: MeetingTitleSchema,
  userName: z.string().min(1).max(MAX_NAME_LEN),
  micDeviceId: z.string().max(MAX_ID_LEN).optional(),
  deepgramApiKey: ApiKeySchema.optional(),
  transcriptionProvider: z.enum(['local', 'deepgram']).optional(),
  whisperModel: WhisperModelSchema.optional()
})

export const CustomBaseUrlSchema = z
  .string()
  .min(1)
  .max(MAX_PATH_LEN)
  .refine(
    (value) => {
      try {
        const parsed = new URL(value)
        if (parsed.protocol === 'https:') return true
        return (
          parsed.protocol === 'http:' &&
          (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
        )
      } catch {
        return false
      }
    },
    { message: 'Base URL must be https, or http on localhost' }
  )

export const AiConfigSchema = z
  .object({
    provider: z.enum(['openai', 'anthropic', 'gemini', 'ollama', 'custom']),
    apiKey: ApiKeySchema.optional(),
    model: z.string().max(MAX_NAME_LEN).optional(),
    baseUrl: z.string().max(MAX_PATH_LEN).optional()
  })
  .superRefine((config, context) => {
    if (config.provider !== 'ollama' && config.provider !== 'custom') return
    if (config.baseUrl === undefined) {
      if (config.provider === 'custom') {
        context.addIssue({ code: 'custom', path: ['baseUrl'], message: 'Base URL is required' })
      }
      return
    }
    const schema = config.provider === 'ollama' ? OllamaUrlSchema : CustomBaseUrlSchema
    const result = schema.safeParse(config.baseUrl)
    if (!result.success) {
      context.addIssue({
        code: 'custom',
        path: ['baseUrl'],
        message: result.error.issues[0]?.message ?? 'Invalid base URL'
      })
    }
  })

export const GenerateNotesArgsSchema = z.object({
  meetingId: MeetingIdSchema,
  templateId: z.string().min(1).max(MAX_ID_LEN),
  ai: AiConfigSchema
})

export const NoteTemplateSchema = z.object({
  id: z.string().min(1).max(MAX_ID_LEN),
  name: z.string().min(1).max(MAX_NAME_LEN),
  instructions: z.string().max(MAX_PATH_LEN),
  sections: z
    .array(
      z.object({
        title: z.string().min(1).max(MAX_NAME_LEN),
        format: z.enum(['paragraph', 'bullets', 'tasks']),
        description: z.string().max(MAX_PATH_LEN)
      })
    )
    .min(1)
    .max(50)
})

export const ChatIdSchema = z.string().regex(/^chat-\d+$/).max(MAX_ID_LEN)

export const RenameChatArgsSchema = z.tuple([ChatIdSchema, z.string().trim().min(1).max(200)])

export const AskSendArgsSchema = z.object({
  chatId: ChatIdSchema.optional(),
  question: z.string().min(1).max(4000),
  ai: AiConfigSchema
})

export const UserTemplatesSchema = z.array(NoteTemplateSchema).max(200)

export const TagSchema = z.object({
  id: z.string().min(1).max(MAX_ID_LEN),
  name: z.string().min(1).max(MAX_NAME_LEN),
  color: z.string().min(1).max(32)
})

export const TagsArraySchema = z.array(TagSchema).max(1000)

export const SetMeetingTagsArgsSchema = z.tuple([
  MeetingIdSchema,
  z.array(z.string().min(1).max(MAX_ID_LEN)).max(1000)
])

export const RenameMeetingArgsSchema = z.tuple([MeetingIdSchema, MeetingTitleSchema])

export const SaveMyNotesArgsSchema = z.tuple([MeetingIdSchema, z.string().max(200_000)])

export const ExportMeetingArgsSchema = z.object({
  meetingId: MeetingIdSchema,
  includeTranscript: z.boolean(),
  format: z.enum(['clipboard', 'markdown', 'pdf'])
})

export const SearchQuerySchema = z.string().max(MAX_NAME_LEN)

export const ConfirmDialogArgsSchema = z.object({
  message: z.string().min(1).max(MAX_PATH_LEN),
  detail: z.string().max(MAX_PATH_LEN),
  confirmLabel: z.string().min(1).max(64)
})

export const DetectorEnabledSchema = z.boolean()
