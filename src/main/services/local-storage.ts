import { app } from 'electron'
import { join } from 'path'
import { mkdir, readFile, writeFile, readdir, rm, copyFile } from 'fs/promises'
import type {
  AskChat,
  MeetingMetadata,
  NoteData,
  NoteTemplate,
  TagDefinition
} from '../../shared/api-types'
import { parseNotesMarkdown } from '../../shared/notes-markdown'

export type { MeetingMetadata, NoteData, TagDefinition }

export interface TranscriptEntry {
  speaker: string | null
  content: string
  timestampStart: number
  timestampEnd: number
}

const DEFAULT_TAGS: TagDefinition[] = [
  { id: 'red', name: 'Red', color: '#FF3B30' },
  { id: 'blue', name: 'Blue', color: '#007AFF' },
  { id: 'green', name: 'Green', color: '#34C759' },
  { id: 'yellow', name: 'Yellow', color: '#FFCC00' }
]

export class LocalStorageService {
  private storagePath: string
  private transcriptBuffers: Map<string, TranscriptEntry[]> = new Map()

  constructor(storagePath?: string) {
    this.storagePath = storagePath ?? join(app.getPath('documents'), 'MINT')
  }

  getStoragePath(): string {
    return this.storagePath
  }

  setStoragePath(newPath: string): void {
    this.storagePath = newPath
  }

  async createMeeting(title: string): Promise<string> {
    await this.ensureStorageDir()

    const now = new Date()
    const isoTimestamp = now
      .toISOString()
      .replace(/:/g, '-')
      .replace(/\.\d+Z$/, '')
    const titleSlug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
    const meetingFolderName = `${isoTimestamp}_${titleSlug}`
    const meetingPath = join(this.storagePath, meetingFolderName)

    await mkdir(meetingPath, { recursive: true })

    const metadata: MeetingMetadata = {
      id: meetingFolderName,
      title,
      status: 'recording',
      startedAt: now.toISOString(),
      endedAt: null
    }

    await writeFile(join(meetingPath, 'metadata.json'), JSON.stringify(metadata, null, 2), 'utf-8')

    const transcriptHeader = `# Transcript — ${title}\n\n`
    await writeFile(join(meetingPath, 'transcript.md'), transcriptHeader, 'utf-8')

    this.transcriptBuffers.set(meetingFolderName, [])

    return meetingFolderName
  }

  async updateMeetingStatus(meetingId: string, status: string, endedAt?: string): Promise<void> {
    const metadataPath = join(this.storagePath, meetingId, 'metadata.json')
    const metadata = await this.readMetadataFile(metadataPath)
    metadata.status = status
    if (endedAt) {
      metadata.endedAt = endedAt
    }
    await writeFile(metadataPath, JSON.stringify(metadata, null, 2), 'utf-8')
  }

  async insertTranscriptChunk(
    meetingId: string,
    speaker: string | null,
    content: string,
    timestampStart: number,
    timestampEnd: number
  ): Promise<void> {
    const transcriptPath = join(this.storagePath, meetingId, 'transcript.md')
    const formattedTimestamp = this.formatTimestamp(timestampStart)
    const speakerLabel = speaker ?? 'Unknown'
    const transcriptLine = `[${formattedTimestamp}] **${speakerLabel}**: ${content}\n`

    await appendToFile(transcriptPath, transcriptLine)

    const entry: TranscriptEntry = { speaker, content, timestampStart, timestampEnd }
    const buffer = this.transcriptBuffers.get(meetingId) ?? []
    buffer.push(entry)
    this.transcriptBuffers.set(meetingId, buffer)
  }

  async getFullTranscript(meetingId: string): Promise<string> {
    const buffer = this.transcriptBuffers.get(meetingId)
    if (buffer && buffer.length > 0) {
      return buffer
        .map(
          (entry) =>
            `[${this.formatTimestamp(entry.timestampStart)}] ${entry.speaker ?? 'Unknown'}: ${entry.content}`
        )
        .join('\n')
    }

    return this.parseTranscriptFileAsPlainText(meetingId)
  }

  async saveNotesMarkdown(meetingId: string, markdown: string): Promise<void> {
    const metadata = await this.getMeeting(meetingId)
    const notesPath = join(this.storagePath, meetingId, 'notes.md')
    await writeFile(notesPath, `# Notes — ${metadata.title}\n\n${markdown}\n`, 'utf-8')
  }

  async getRawNotes(meetingId: string): Promise<string> {
    return this.readOptionalFile(join(this.storagePath, meetingId, 'notes.md'))
  }

  async getMyNotes(meetingId: string): Promise<string> {
    return this.readOptionalFile(join(this.storagePath, meetingId, 'my-notes.md'))
  }

  async saveMyNotes(meetingId: string, text: string): Promise<void> {
    await writeFile(join(this.storagePath, meetingId, 'my-notes.md'), text, 'utf-8')
  }

  async getUserTemplates(): Promise<NoteTemplate[]> {
    return this.readJsonList<NoteTemplate>('templates.json', 'templates')
  }

  // Missing file -> []. Unparseable file -> back it up and return [] so the next save can't destroy it.
  private async readJsonList<Item>(fileName: string, key: string): Promise<Item[]> {
    const filePath = join(this.storagePath, fileName)
    let raw: string
    try {
      raw = await readFile(filePath, 'utf-8')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT')
        console.error(`[MINT] Can't read ${fileName}:`, error)
      return []
    }
    try {
      const list = JSON.parse(raw)?.[key]
      if (!Array.isArray(list)) throw new Error(`${fileName}: ${key} is not an array`)
      return list as Item[]
    } catch (error) {
      console.error(`[MINT] ${fileName} is corrupt, backing it up:`, error)
      await copyFile(filePath, `${filePath}.corrupt-${Date.now()}`)
      return []
    }
  }

  async saveUserTemplates(templates: NoteTemplate[]): Promise<void> {
    await this.ensureStorageDir()
    await writeFile(
      join(this.storagePath, 'templates.json'),
      JSON.stringify({ templates }, null, 2),
      'utf-8'
    )
  }

  async getChats(): Promise<AskChat[]> {
    return this.readJsonList<AskChat>('chats.json', 'chats')
  }

  async saveChats(chats: AskChat[]): Promise<void> {
    await this.ensureStorageDir()
    await writeFile(
      join(this.storagePath, 'chats.json'),
      JSON.stringify({ chats }, null, 2),
      'utf-8'
    )
  }

  async setMeetingTemplate(meetingId: string, templateId: string): Promise<void> {
    const metadataPath = join(this.storagePath, meetingId, 'metadata.json')
    const metadata = await this.readMetadataFile(metadataPath)
    metadata.templateId = templateId
    await writeFile(metadataPath, JSON.stringify(metadata, null, 2), 'utf-8')
  }

  async listMeetings(): Promise<MeetingMetadata[]> {
    await this.ensureStorageDir()

    const entries = await readdir(this.storagePath, { withFileTypes: true })
    const meetings: MeetingMetadata[] = []

    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      try {
        const metadataPath = join(this.storagePath, entry.name, 'metadata.json')
        const metadata = await this.readMetadataFile(metadataPath)
        meetings.push(await this.repairEndedAt(entry.name, metadata))
      } catch {
        // Skip directories without valid metadata
      }
    }

    meetings.sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())

    return meetings
  }

  async searchMeetings(query: string): Promise<MeetingMetadata[]> {
    if (!query.trim()) return []

    const needle = query.toLowerCase()
    const meetings = await this.listMeetings()
    const results: MeetingMetadata[] = []

    for (const meeting of meetings) {
      if (meeting.title.toLowerCase().includes(needle)) {
        results.push(meeting)
        continue
      }

      const meetingDir = join(this.storagePath, meeting.id)
      let matched = false

      for (const filename of ['transcript.md', 'notes.md', 'my-notes.md']) {
        try {
          const content = await readFile(join(meetingDir, filename), 'utf-8')
          if (content.toLowerCase().includes(needle)) {
            matched = true
            break
          }
        } catch {
          // file may not exist yet
        }
      }

      if (matched) results.push(meeting)
    }

    return results
  }

  async getMeeting(meetingId: string): Promise<MeetingMetadata> {
    const metadataPath = join(this.storagePath, meetingId, 'metadata.json')
    return this.readMetadataFile(metadataPath)
  }

  async getNote(meetingId: string): Promise<NoteData | null> {
    const notesPath = join(this.storagePath, meetingId, 'notes.md')
    let notesContent: string
    try {
      notesContent = await readFile(notesPath, 'utf-8')
    } catch {
      return null
    }

    return parseNotesMarkdown(notesContent)
  }

  async getTranscripts(meetingId: string): Promise<TranscriptEntry[]> {
    const transcriptPath = join(this.storagePath, meetingId, 'transcript.md')
    let transcriptContent: string
    try {
      transcriptContent = await readFile(transcriptPath, 'utf-8')
    } catch {
      return []
    }

    return this.parseTranscriptMarkdown(transcriptContent)
  }

  async deleteMeeting(meetingId: string): Promise<void> {
    const meetingPath = join(this.storagePath, meetingId)
    await rm(meetingPath, { recursive: true, force: true })
    this.transcriptBuffers.delete(meetingId)
  }

  async renameMeeting(meetingId: string, newTitle: string): Promise<void> {
    const metadataPath = join(this.storagePath, meetingId, 'metadata.json')
    const metadata = await this.readMetadataFile(metadataPath)
    metadata.title = newTitle
    await writeFile(metadataPath, JSON.stringify(metadata, null, 2), 'utf-8')
  }

  clearTranscriptBuffer(meetingId: string): void {
    this.transcriptBuffers.delete(meetingId)
  }

  async getTags(): Promise<TagDefinition[]> {
    await this.ensureStorageDir()
    const tagsPath = join(this.storagePath, 'tags.json')
    try {
      const raw = await readFile(tagsPath, 'utf-8')
      const data = JSON.parse(raw)
      return data.tags as TagDefinition[]
    } catch {
      await writeFile(tagsPath, JSON.stringify({ tags: DEFAULT_TAGS }, null, 2), 'utf-8')
      return DEFAULT_TAGS
    }
  }

  async saveTags(tags: TagDefinition[]): Promise<void> {
    await this.ensureStorageDir()
    const tagsPath = join(this.storagePath, 'tags.json')
    await writeFile(tagsPath, JSON.stringify({ tags }, null, 2), 'utf-8')
  }

  async setMeetingTags(meetingId: string, tags: string[]): Promise<void> {
    const metadataPath = join(this.storagePath, meetingId, 'metadata.json')
    const metadata = await this.readMetadataFile(metadataPath)
    metadata.tags = tags
    await writeFile(metadataPath, JSON.stringify(metadata, null, 2), 'utf-8')
  }

  // --- Private helpers ---

  private async ensureStorageDir(): Promise<void> {
    await mkdir(this.storagePath, { recursive: true })
  }

  private async readMetadataFile(metadataPath: string): Promise<MeetingMetadata> {
    const rawContent = await readFile(metadataPath, 'utf-8')
    try {
      return JSON.parse(rawContent) as MeetingMetadata
    } catch {
      throw new Error(`Corrupted metadata file: ${metadataPath}`)
    }
  }

  private async readOptionalFile(filePath: string): Promise<string> {
    try {
      return await readFile(filePath, 'utf-8')
    } catch {
      return ''
    }
  }

  // Note generation used to stamp endedAt with the time notes were made, so some meetings
  // showed days-long lengths. When the transcript ends far earlier, trust the transcript.
  // ponytail: only meetings saved as over an hour are checked, so smaller skews remain.
  private async repairEndedAt(
    meetingId: string,
    metadata: MeetingMetadata
  ): Promise<MeetingMetadata> {
    if (!metadata.endedAt) return metadata
    const startMs = new Date(metadata.startedAt).getTime()
    const savedSeconds = (new Date(metadata.endedAt).getTime() - startMs) / 1000
    if (!(savedSeconds > 60 * 60)) return metadata
    const lastSecond = (await this.getTranscripts(meetingId)).at(-1)?.timestampStart ?? 0
    if (lastSecond === 0 || lastSecond + 30 * 60 >= savedSeconds) return metadata
    const repaired = { ...metadata, endedAt: new Date(startMs + lastSecond * 1000).toISOString() }
    await writeFile(
      join(this.storagePath, meetingId, 'metadata.json'),
      JSON.stringify(repaired, null, 2),
      'utf-8'
    )
    return repaired
  }

  private formatTimestamp(seconds: number): string {
    const totalSeconds = Math.floor(seconds)
    const minutes = Math.floor(totalSeconds / 60)
    const remainingSeconds = totalSeconds % 60
    return `${String(minutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}`
  }

  private async parseTranscriptFileAsPlainText(meetingId: string): Promise<string> {
    const entries = await this.getTranscripts(meetingId)
    return entries.map((entry) => `${entry.speaker ?? 'Unknown'}: ${entry.content}`).join('\n')
  }

  private parseTranscriptMarkdown(markdownContent: string): TranscriptEntry[] {
    const entries: TranscriptEntry[] = []
    const transcriptLinePattern = /^\[(\d{2,}):(\d{2})\]\s\*\*(.+?)\*\*:\s(.+)$/

    for (const line of markdownContent.split('\n')) {
      const match = line.match(transcriptLinePattern)
      if (!match) continue

      const minutes = parseInt(match[1], 10)
      const seconds = parseInt(match[2], 10)
      const timestampInSeconds = minutes * 60 + seconds
      const speaker = match[3]
      const content = match[4]

      entries.push({
        speaker,
        content,
        timestampStart: timestampInSeconds,
        timestampEnd: timestampInSeconds
      })
    }

    return entries
  }
}

async function appendToFile(filePath: string, content: string): Promise<void> {
  const { appendFile } = await import('fs/promises')
  await appendFile(filePath, content, 'utf-8')
}
