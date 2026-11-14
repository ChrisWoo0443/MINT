import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createElement, type ComponentType } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Library } from '../src/renderer/src/lib/use-library'
import type { MeetingCardProps } from '../src/renderer/src/components/MeetingCard'
import type { MeetingListProps } from '../src/renderer/src/components/MeetingList'

const stylesheet = readFileSync(join(__dirname, '../src/renderer/src/styles/global.css'), 'utf8')

// ---------- CSS helpers ----------

function readToken(tokenName: string): string {
  const match = stylesheet.match(new RegExp(`${tokenName}:\\s*([^;]+);`))
  if (!match) throw new Error(`token ${tokenName} not found`)
  return match[1].trim()
}

function readDarkToken(tokenName: string): string {
  const openingMarker = '@media (prefers-color-scheme: dark)'
  const markerIndex = stylesheet.indexOf(openingMarker)
  if (markerIndex === -1) throw new Error('dark color scheme block not found')
  let depth = 0
  let cursor = stylesheet.indexOf('{', markerIndex)
  const blockStart = cursor
  for (; cursor < stylesheet.length; cursor++) {
    if (stylesheet[cursor] === '{') depth++
    if (stylesheet[cursor] === '}' && --depth === 0) break
  }
  const darkBlock = stylesheet.slice(blockStart, cursor)
  const match = darkBlock.match(new RegExp(`${tokenName}:\\s*([^;]+);`))
  if (!match) throw new Error(`dark token ${tokenName} not found`)
  return match[1].trim()
}

const schemes = ['light', 'dark'] as const
const tokenReader = (scheme: (typeof schemes)[number]): ((tokenName: string) => string) =>
  scheme === 'light' ? readToken : readDarkToken

function readRule(selector: string): string {
  const escapedSelector = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = stylesheet.match(new RegExp(`(^|\\n)${escapedSelector}\\s*\\{([^}]*)\\}`))
  if (!match) throw new Error(`rule ${selector} not found`)
  return match[2]
}

type Rgba = [number, number, number, number]

function parseColor(colorValue: string): Rgba {
  const hexMatch = colorValue.match(/^#([0-9a-f]{6})$/i)
  if (hexMatch) {
    const hex = hexMatch[1]
    return [0, 2, 4].map((offset) => parseInt(hex.slice(offset, offset + 2), 16)).concat(1) as Rgba
  }
  const rgbaMatch = colorValue.match(/rgba?\(([^)]+)\)/)
  if (!rgbaMatch) throw new Error(`cannot parse color ${colorValue}`)
  const channels = rgbaMatch[1]
    .split(/[\s,/]+/)
    .filter(Boolean)
    .map(Number)
  return [channels[0], channels[1], channels[2], channels[3] ?? 1]
}

function flatten(foreground: Rgba, background: Rgba): Rgba {
  const alpha = foreground[3]
  return [0, 1, 2]
    .map((index) => Math.round(foreground[index] * alpha + background[index] * (1 - alpha)))
    .concat(1) as Rgba
}

function relativeLuminance([red, green, blue]: Rgba): number {
  const linear = (channel: number): number => {
    const scaled = channel / 255
    return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue)
}

function contrastRatio(foregroundValue: string, backgroundValue: string): number {
  const background = parseColor(backgroundValue)
  const foreground = flatten(parseColor(foregroundValue), background)
  const [lighter, darker] = [relativeLuminance(foreground), relativeLuminance(background)].sort(
    (first, second) => second - first
  )
  return (lighter + 0.05) / (darker + 0.05)
}

function tintOver(tintValue: string, alpha: number, backgroundValue: string): string {
  const [red, green, blue] = flatten(
    [...parseColor(tintValue).slice(0, 3), alpha] as Rgba,
    parseColor(backgroundValue)
  )
  return `rgb(${red}, ${green}, ${blue})`
}

function stripReducedMotionBlocks(css: string): string {
  const openingMarker = '@media (prefers-reduced-motion: no-preference)'
  let remaining = css
  let markerIndex = remaining.indexOf(openingMarker)
  while (markerIndex !== -1) {
    let depth = 0
    let cursor = remaining.indexOf('{', markerIndex)
    for (; cursor < remaining.length; cursor++) {
      if (remaining[cursor] === '{') depth++
      if (remaining[cursor] === '}' && --depth === 0) break
    }
    remaining = remaining.slice(0, markerIndex) + remaining.slice(cursor + 1)
    markerIndex = remaining.indexOf(openingMarker)
  }
  return remaining
}

// ---------- CSS assertions ----------

describe('stylesheet contrast', () => {
  it('tertiary text passes 4.5:1 on every surface', () => {
    for (const scheme of schemes) {
      const token = tokenReader(scheme)
      for (const surface of [
        '--color-bg-primary',
        '--color-bg-secondary',
        '--color-bg-elevated',
        '--color-bg-input'
      ]) {
        expect(
          contrastRatio(token('--color-text-tertiary'), token(surface)),
          `${scheme} ${surface}`
        ).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('tertiary text passes 4.5:1 on the selected row tint', () => {
    for (const scheme of schemes) {
      const token = tokenReader(scheme)
      const selected = parseColor(token('--color-bg-selected'))
      const selectedRow = tintOver(
        `rgb(${selected.slice(0, 3).join(', ')})`,
        selected[3],
        token('--color-bg-primary')
      )
      expect(
        contrastRatio(token('--color-text-tertiary'), selectedRow),
        scheme
      ).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('primary button text passes on the primary fill and hover', () => {
    const buttonRule = readRule('button')
    expect(buttonRule).toMatch(/background:\s*var\(--color-primary-fill\)/)
    expect(buttonRule).toMatch(/color:\s*var\(--color-on-primary-fill\)/)
    for (const scheme of schemes) {
      const token = tokenReader(scheme)
      const onFill = token('--color-on-primary-fill')
      expect(contrastRatio(onFill, token('--color-primary-fill')), scheme).toBeGreaterThanOrEqual(
        4.5
      )
      expect(
        contrastRatio(onFill, token('--color-primary-fill-hover')),
        scheme
      ).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('red fills use a fill token that passes with white text', () => {
    for (const scheme of schemes) {
      const token = tokenReader(scheme)
      expect(contrastRatio('#ffffff', token('--color-danger-fill')), scheme).toBeGreaterThanOrEqual(
        4.5
      )
      expect(
        contrastRatio('#ffffff', token('--color-danger-fill-hover')),
        scheme
      ).toBeGreaterThanOrEqual(4.5)
    }
    for (const selector of ['.stop-button', '.danger-button', '.overlay-stop-button']) {
      expect(readRule(selector)).toMatch(/background:\s*var\(--color-danger-fill\)/)
    }
  })

  it('red text passes on plain and tinted backgrounds', () => {
    for (const scheme of schemes) {
      const token = tokenReader(scheme)
      const backgroundPrimary = token('--color-bg-primary')
      const errorTint = tintOver('#ef4444', 0.1, backgroundPrimary)
      expect(
        contrastRatio(token('--color-danger'), backgroundPrimary),
        scheme
      ).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(token('--color-danger'), errorTint), scheme).toBeGreaterThanOrEqual(4.5)
      const badgeTint = tintOver('#ef4444', 0.15, token('--color-bg-secondary'))
      expect(
        contrastRatio(token('--color-status-failed'), badgeTint),
        scheme
      ).toBeGreaterThanOrEqual(4.5)
      expect(
        contrastRatio(token('--color-status-recording'), badgeTint),
        scheme
      ).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('search highlight uses dark text on a solid fill with no animation', () => {
    const highlightRule = readRule('.search-highlight')
    expect(highlightRule).toMatch(/background:\s*var\(--color-highlight\)/)
    expect(highlightRule).toMatch(/color:\s*var\(--color-highlight-text\)/)
    expect(highlightRule).not.toMatch(/animation/)
    for (const scheme of schemes) {
      const token = tokenReader(scheme)
      expect(
        contrastRatio(token('--color-highlight-text'), token('--color-highlight')),
        scheme
      ).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('input borders reach 3:1 against the page', () => {
    for (const scheme of schemes) {
      const token = tokenReader(scheme)
      expect(
        contrastRatio(token('--color-border-strong'), token('--color-bg-primary')),
        scheme
      ).toBeGreaterThanOrEqual(3)
    }
  })

  it('focus ring reaches 3:1 against the page in both schemes', () => {
    for (const scheme of schemes) {
      const token = tokenReader(scheme)
      expect(
        contrastRatio(token('--color-accent'), token('--color-bg-primary')),
        scheme
      ).toBeGreaterThanOrEqual(3)
    }
  })
})

describe('stylesheet behavior', () => {
  it('keeps text selectable', () => {
    expect(readRule('body')).not.toMatch(/user-select/)
  })

  it('gates every animation and movement behind prefers-reduced-motion', () => {
    const ungatedCss = stripReducedMotionBlocks(stylesheet)
    expect(ungatedCss).not.toMatch(/animation:/)
    expect(ungatedCss).not.toMatch(/transition:\s*transform/)
    expect(ungatedCss).not.toMatch(/scroll-behavior:\s*smooth/)
  })

  it('caps summary line length', () => {
    expect(readRule('.summary-section p')).toMatch(/max-width:\s*\d+ch/)
    expect(readRule('.summary-section ul li')).toMatch(/max-width:\s*\d+ch/)
  })

  it('keeps the folder Browse button neutral so each view has one filled action', () => {
    expect(readRule('.storage-picker button')).toMatch(/background:\s*var\(--color-bg-elevated\)/)
  })

  it('lets error hints override the hint color', () => {
    expect(readRule('.setup-hint,\n.settings-hint')).not.toMatch(/color:[^;]*!important/)
  })

  it('does not clip the card title focus ring', () => {
    expect(readRule('.meeting-card-title')).not.toMatch(/overflow/)
  })

  it('has no gradients, glows or backdrop blur', () => {
    expect(stylesheet).not.toMatch(/gradient\(|backdrop-filter|text-shadow/)
  })

  it('AI notes text uses the secondary color', () => {
    expect(readRule('.summary-section p')).toMatch(/color:\s*var\(--color-text-secondary\)/)
  })

  it('stale note details use the tertiary color at full opacity', () => {
    const staleRule = readRule('.note-line-details.stale')
    expect(staleRule).toMatch(/color:\s*var\(--color-text-tertiary\)/)
    expect(staleRule).not.toMatch(/opacity/)
  })

  it('note lines wrap and grow instead of scrolling sideways', () => {
    const lineRule = readRule('.note-line-input')
    expect(lineRule).toMatch(/field-sizing:\s*content/)
    expect(lineRule).toMatch(/resize:\s*none/)
  })

  it('focused note lines show only a soft background, no ring or accent bar', () => {
    const focusRule = readRule('.note-line-input:focus-visible')
    expect(focusRule).toMatch(/outline:\s*none/)
    expect(focusRule).not.toMatch(/box-shadow/)
    expect(readRule('.note-line-input:focus')).toMatch(/background:\s*var\(--color-bg-hover\)/)
  })
})

// ---------- Markup assertions ----------

const storage = new Map<string, string>()

function render<Props extends object>(component: ComponentType<Props>, props: Props): string {
  return renderToStaticMarkup(createElement(component, props))
}

const sampleTags = [
  { id: 'yellow', name: 'Yellow', color: '#FFCC00' },
  { id: 'blue', name: 'Blue', color: '#007AFF' }
]
const sampleMeeting = {
  id: 'meeting-1',
  title: 'Planning sync',
  startedAt: '2026-11-01T10:00:00.000Z',
  endedAt: '2026-11-01T10:30:00.000Z',
  status: 'completed',
  tags: ['yellow']
}

function sampleLibrary(): Library {
  return {
    meetings: [sampleMeeting],
    tags: sampleTags,
    customSections: [{ id: 'section-1', name: 'Hiring' }],
    sectionAssignments: {},
    reload: async () => {},
    removeMeeting: () => {},
    toggleTag: async () => {},
    moveMeeting: () => {},
    addSection: () => 'section-2',
    renameSection: () => {},
    deleteSection: () => {}
  }
}

function cardProps(): MeetingCardProps {
  return {
    meeting: sampleMeeting,
    availableTags: sampleTags,
    selected: false,
    isLive: false,
    onClick: () => {}
  }
}

function listProps(overrides: Partial<MeetingListProps> = {}): MeetingListProps {
  return {
    library: sampleLibrary(),
    sectionFilter: null,
    selectedMeetingId: null,
    recordingMeetingId: null,
    isRecording: false,
    searchQuery: '',
    onSearchQueryChange: () => {},
    onAsk: () => {},
    asking: false,
    askError: null,
    onSelectMeeting: () => {},
    ...overrides
  }
}

describe('component markup', () => {
  beforeAll(() => {
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, String(value)),
      removeItem: (key: string) => storage.delete(key),
      clear: () => storage.clear()
    })
    vi.stubGlobal('location', { search: '' })
    vi.stubGlobal('window', globalThis)
  })

  beforeEach(() => storage.clear())

  it('MeetingCard opens via a button and shows tags as dots with names', async () => {
    const { MeetingCard } = await import('../src/renderer/src/components/MeetingCard')
    const markup = render(MeetingCard, cardProps())
    expect(markup).toMatch(
      /<button[^>]*class="meeting-card-title"[^>]*><span class="meeting-card-title-text">Planning sync<\/span><\/button>/
    )
    expect(markup).not.toContain('aria-label="Delete meeting"')
    expect(markup).toMatch(/class="meeting-card-tags"[^>]*title="Yellow"/)
    expect(markup).toMatch(/<span class="visually-hidden">Tags: Yellow<\/span>/)
    expect(markup).not.toContain('tag-label')
  })

  it('MeetingCard has a ⋯ options button when it has a menu', async () => {
    const { MeetingCard } = await import('../src/renderer/src/components/MeetingCard')
    const withMenu = render(MeetingCard, { ...cardProps(), onOptions: () => {} })
    expect(withMenu).toMatch(
      /<button type="button" class="meeting-card-options" aria-label="Meeting options: [^"]+" aria-haspopup="menu"/
    )
    expect(render(MeetingCard, cardProps())).not.toContain('meeting-card-options')
  })

  it('Ask chats use a ⋯ menu and right-click instead of separate rename and delete icons', () => {
    const askSource = readFileSync(
      join(__dirname, '../src/renderer/src/components/AskPage.tsx'),
      'utf8'
    )
    expect(askSource).toContain('className="ask-chat-options"')
    expect(askSource).toContain('aria-haspopup="menu"')
    expect(askSource).toContain('onContextMenu')
    expect(askSource).toContain('showChatMenu')
    expect(askSource).not.toContain('ask-chat-rename"')
    expect(askSource).not.toContain('ask-chat-delete')
  })

  it('MeetingCard shows only the time under Today and names problems', async () => {
    const { MeetingCard } = await import('../src/renderer/src/components/MeetingCard')
    const time = new Date(sampleMeeting.startedAt).toLocaleTimeString(undefined, {
      hour: 'numeric',
      minute: '2-digit'
    })
    const today = render(MeetingCard, { ...cardProps(), groupKey: 'today' })
    expect(today).toContain(`${time} · 30 min`)
    const failed = render(MeetingCard, {
      ...cardProps(),
      groupKey: 'today',
      meeting: { ...sampleMeeting, status: 'failed' }
    })
    expect(failed).toMatch(/<span class="status-failed">Failed<\/span> · /)
  })

  it('MeetingCard exposes the meeting date to assistive tech', async () => {
    const { MeetingCard } = await import('../src/renderer/src/components/MeetingCard')
    const markup = render(MeetingCard, cardProps())
    const shortDate = new Date(sampleMeeting.startedAt).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric'
    })
    const metaMatch = markup.match(/<div class="meeting-card-meta"([^>]*)>(.*?)<\/div>/)
    expect(metaMatch).not.toBeNull()
    expect(metaMatch![1]).not.toContain('aria-hidden')
    expect(metaMatch![2]).toContain(shortDate)
  })

  const pillProps = {
    isRecording: false,
    recordingStartedAt: null,
    canRecord: true,
    startError: null,
    onStart: () => {},
    onStop: () => {},
    onShowLive: () => {}
  }

  it('RecordPill offers Start recording when idle', async () => {
    const { RecordPill } = await import('../src/renderer/src/components/RecordPill')
    const markup = render(RecordPill, pillProps)
    expect(markup).toContain('<button class="record-pill" title="Record (⌘R)">')
    expect(markup).toContain('Start recording')
    expect(markup).not.toContain('>Stop</button>')
  })

  it('RecordPill shows the timer and Stop while recording', async () => {
    const { RecordPill } = await import('../src/renderer/src/components/RecordPill')
    const markup = render(RecordPill, {
      ...pillProps,
      isRecording: true,
      recordingStartedAt: Date.now()
    })
    expect(markup).toContain('>Stop</button>')
    expect(markup).toContain('aria-label="Recording 00:00, return to live view"')
    expect(markup).not.toContain('Start recording')
  })

  it('MeetingList no longer holds the record button', async () => {
    const { MeetingList } = await import('../src/renderer/src/components/MeetingList')
    const markup = render(MeetingList, listProps())
    expect(markup).not.toContain('record-button')
    expect(markup).not.toContain('meeting-list-footer')
  })

  it('wraps the detail toolbar instead of letting it slide under the list on narrow panes', () => {
    expect(readRule('.detail-toolbar')).toMatch(/flex-wrap:\s*wrap/)
  })

  it('floats the record pill over the bottom of the detail column', () => {
    const dock = readRule('.record-pill-dock')
    expect(dock).toMatch(/position:\s*absolute/)
    expect(dock).toMatch(/grid-area:\s*detail/)
    expect(readRule('.record-pill')).toMatch(/border-radius:\s*999px/)
  })

  it('keeps a visible focus ring on custom toggles and choice cards', () => {
    expect(stylesheet).toMatch(
      /\.toggle-row input:focus-visible,\s*\.choice-card input:focus-visible\s*\{[^}]*outline:\s*2px solid/
    )
  })

  it('TagPicker exposes its expanded state', async () => {
    const { TagPicker } = await import('../src/renderer/src/components/TagPicker')
    const markup = render(TagPicker, {
      tags: sampleTags,
      selectedTagIds: [],
      onToggleTag: () => {}
    })
    expect(markup).toContain('aria-expanded="false"')
  })

  it('RecordPill surfaces errors and recording blockers', async () => {
    const { RecordPill } = await import('../src/renderer/src/components/RecordPill')
    const blocked = render(RecordPill, {
      ...pillProps,
      canRecord: false,
      startError: 'Unable to start recording.'
    })
    expect(blocked).toMatch(/role="alert"[^>]*>.*Unable to start recording\./)
    expect(blocked).toContain('add a Deepgram API key in Settings')
    expect(blocked).toMatch(/<button class="record-pill"[^>]*disabled/)
  })

  it('Sidebar offers folders with new and options buttons, and adjacent nav items', async () => {
    const { Sidebar } = await import('../src/renderer/src/components/Sidebar')
    const markup = render(Sidebar, {
      view: 'meetings',
      sectionFilter: null,
      library: sampleLibrary(),
      isRecording: false,
      recordingStartedAt: null,
      onNavigate: () => {},
      settingsOpen: false,
      onOpenSettings: () => {},
      onSelectSection: () => {},
      onDeleteSection: () => {},
      renamingSectionId: null,
      onRenamingChange: () => {}
    })
    expect(markup).toContain('>Folders</h2>')
    expect(markup).toContain('aria-label="New folder"')
    expect(markup).toMatch(
      /<button[^>]*class="sidebar-folder-options"[^>]*aria-label="Folder options: Hiring"[^>]*aria-haspopup="menu"[^>]*aria-expanded="false"/
    )
    // Visible text and labels say folder, never section.
    expect(markup).not.toMatch(/>[^<]*[Ss]ection[^<]*<|(aria-label|title)="[^"]*[Ss]ection/)
    expect(markup).toMatch(
      /<button class="nav-item nav-meetings[^"]*"[^>]*aria-current="page"[^>]*>Meetings<\/button><button class="nav-item nav-ask[^"]*"[^>]*>Ask<\/button><\/div>/
    )
    // Settings is a gear button beside the user's name at the bottom of the sidebar.
    expect(markup).toMatch(
      /<span class="sidebar-user">[^<]*<\/span><button class="sidebar-settings[^"]*"[^>]*aria-label="Settings"[^>]*><\/button><\/div><\/nav>$/
    )
    expect(markup).not.toContain('>Settings</button>')
    expect(markup).toMatch(/<button[^>]*class="sidebar-section"[^>]*>Hiring<\/button>/)
  })

  it('LiveRecording shows labeled note line inputs in the notes panel', async () => {
    const { LiveRecording } = await import('../src/renderer/src/components/LiveRecording')
    const markup = render(LiveRecording, { meetingId: 'mtg-1', onStop: () => {} })
    const panel = markup.slice(markup.indexOf('live-notes-panel'))
    expect(panel).toContain('>Your notes</h3>')
    expect(panel).toMatch(/<textarea[^>]*class="note-line-input"[^>]*aria-label="Note 1"/)
    expect(panel).toContain('placeholder="Write a note…"')
  })

  it('NoteLinesEditor renders one labeled input per line', async () => {
    const { NoteLinesEditor } = await import('../src/renderer/src/components/NoteLinesEditor')
    const markup = render(NoteLinesEditor, {
      meetingId: 'mtg-1',
      text: 'A\nB',
      onTextChange: () => {}
    })
    expect(markup).toMatch(
      /<textarea(?=[^>]*aria-label="Note 1")(?=[^>]*rows="1")[^>]*>A<\/textarea>/
    )
    expect(markup).toContain('aria-label="Note 2"')
    expect(markup).toContain('placeholder="Write a note…"')
    expect(markup).not.toContain('<input')
  })

  it('NoteLinesEditor puts only one note line in the tab order', async () => {
    const { NoteLinesEditor } = await import('../src/renderer/src/components/NoteLinesEditor')
    const tabIndexOf = (markup: string, label: string): string | undefined =>
      markup.match(
        new RegExp(`<textarea(?=[^>]*aria-label="${label}")[^>]*tabindex="(-?\\d)"`)
      )?.[1]
    const withLines = render(NoteLinesEditor, {
      meetingId: 'mtg-1',
      text: 'A\nB',
      onTextChange: () => {}
    })
    expect(['Note 1', 'Note 2', 'Note 3'].map((label) => tabIndexOf(withLines, label))).toEqual([
      '0',
      '-1',
      '-1'
    ])
    const empty = render(NoteLinesEditor, { meetingId: 'mtg-1', text: '', onTextChange: () => {} })
    expect(tabIndexOf(empty, 'Note 1')).toBe('0')
  })

  it('NoteLinesEditor shows AI details and stale note', async () => {
    const { NoteLinesEditor } = await import('../src/renderer/src/components/NoteLinesEditor')
    const markup = render(NoteLinesEditor, {
      meetingId: 'mtg-1',
      text: 'A',
      onTextChange: () => {},
      woven: [{ text: 'A', details: ['a'], stale: true }]
    })
    expect(markup).toContain('note-line-details')
    expect(markup).toContain('Out of date — regenerate to update')
  })

  it('LiveRecording renders two level meters and a Stop button', async () => {
    const { LiveRecording } = await import('../src/renderer/src/components/LiveRecording')
    const markup = render(LiveRecording, { meetingId: 'mtg-1', onStop: () => {} })
    expect(markup.match(/role="meter"/g)).toHaveLength(2)
    expect(markup).toContain('aria-label="Microphone level"')
    expect(markup).toContain('aria-label="Meeting audio level"')
    expect(markup).toContain('>Stop</button>')
  })

  it('LiveRecording saves the title through renameMeeting', () => {
    const source = readFileSync(
      join(__dirname, '../src/renderer/src/components/LiveRecording.tsx'),
      'utf8'
    )
    expect(source).toContain('renameMeeting(')
  })

  it('LiveRecording labels the title input', async () => {
    const { LiveRecording } = await import('../src/renderer/src/components/LiveRecording')
    expect(render(LiveRecording, { onStop: () => {} })).toContain('aria-label="Meeting title"')
  })

  it('Settings lists its sections and shows one at a time', async () => {
    const { Settings } = await import('../src/renderer/src/components/Settings')
    const markup = render(Settings, { onRerunOnboarding: () => {}, onResetApp: () => {} })
    expect(markup).toMatch(/<nav class="settings-nav" aria-label="Settings sections">/)
    expect(markup).toContain(
      '<button type="button" class="settings-nav-item" aria-current="true">Profile</button>'
    )
    expect(markup).toContain('<button type="button" class="settings-nav-item">AI Provider</button>')
    expect(markup).toMatch(/<section class="settings-card" id="settings-profile">/)
    expect(markup).toMatch(/<section class="settings-card" id="settings-audio" hidden="">/)
    // Every block belongs to a section, so nothing shows under every tab.
    expect(markup).toContain(
      '<button type="button" class="settings-nav-item">Note Templates</button>'
    )
    expect(markup).toMatch(/<div id="settings-templates" hidden="">/)
    expect(markup).not.toContain('page-title')
  })

  it('SettingsDialog is a labelled modal with a close button', async () => {
    const { SettingsDialog } = await import('../src/renderer/src/components/SettingsDialog')
    const markup = render(SettingsDialog, { onClose: () => {}, children: 'content' })
    expect(markup).toMatch(
      /<dialog class="settings-dialog" aria-labelledby="settings-dialog-title"/
    )
    expect(markup).toContain('<h2 id="settings-dialog-title"')
    expect(markup).toMatch(/<button[^>]*aria-label="Close settings"/)
  })

  it('App opens Settings as a dialog, not a page', async () => {
    storage.set('onboardingComplete', 'true')
    const { default: App } = await import('../src/renderer/src/App')
    const appSource = readFileSync(join(__dirname, '../src/renderer/src/App.tsx'), 'utf8')
    expect(appSource).not.toContain("'settings'")
    expect(appSource).toContain('<SettingsDialog')
    expect(render(App, {})).toMatch(
      /<button class="sidebar-settings"[^>]*aria-label="Settings"[^>]*aria-haspopup="dialog"/
    )
  })

  it('Settings binds the meetings folder label to its input', async () => {
    const { Settings } = await import('../src/renderer/src/components/Settings')
    const markup = render(Settings, { onRerunOnboarding: () => {}, onResetApp: () => {} })
    expect(markup).toContain('for="meetings-folder"')
    expect(markup).toContain('id="meetings-folder"')
  })

  it('Settings offers every AI provider', async () => {
    const { Settings } = await import('../src/renderer/src/components/Settings')
    const markup = render(Settings, { onRerunOnboarding: () => {}, onResetApp: () => {} })
    const providerSelect = markup.match(/<select[^>]*id="notes-provider"[\s\S]*?<\/select>/)![0]
    for (const provider of ['openai', 'anthropic', 'gemini', 'ollama', 'custom']) {
      expect(providerSelect).toContain(`value="${provider}"`)
    }
    expect(markup).toContain('>AI Provider</h3>')
  })

  it('Settings has a Detect Zoom meetings toggle', async () => {
    const { Settings } = await import('../src/renderer/src/components/Settings')
    const markup = render(Settings, { onRerunOnboarding: () => {}, onResetApp: () => {} })
    expect(markup).toMatch(
      /<label[^>]*>\s*<input[^>]*type="checkbox"[^>]*checked[^>]*\/?>\s*Detect Zoom meetings/
    )
    expect(markup).toContain('Nothing records until you click it.')
  })

  it('Settings has a template section and no custom prompt textarea', async () => {
    const { Settings } = await import('../src/renderer/src/components/Settings')
    const markup = render(Settings, { onRerunOnboarding: () => {}, onResetApp: () => {} })
    expect(markup).toContain('Note Templates')
    expect(markup).toContain('id="default-template"')
    expect(markup).toContain('>Duplicate</button>')
    expect(markup).not.toContain('custom-prompt')
  })

  it('Settings shows the Ollama context hint', async () => {
    storage.set('notesProvider', 'ollama')
    const { Settings } = await import('../src/renderer/src/components/Settings')
    const markup = render(Settings, { onRerunOnboarding: () => {}, onResetApp: () => {} })
    expect(markup).toContain('Long meetings need a larger context length')
    expect(markup).toContain('Ollama’s settings.')
  })

  it('Settings shows the base URL for a custom provider', async () => {
    storage.set('notesProvider', 'custom')
    const { Settings } = await import('../src/renderer/src/components/Settings')
    const markup = render(Settings, { onRerunOnboarding: () => {}, onResetApp: () => {} })
    expect(markup).toContain('id="custom-base-url"')
    expect(markup).toContain('id="custom-model"')
  })

  it('AudioSetup keeps Get Started enabled and validates on submit', async () => {
    const { AudioSetup } = await import('../src/renderer/src/components/AudioSetup')
    const markup = render(AudioSetup, { onComplete: () => {} })
    expect(markup).toMatch(/<button[^>]*>Get Started<\/button>/)
    expect(markup).not.toMatch(/<button[^>]*disabled[^>]*>Get Started/)
    expect(markup).toContain('<strong>Record</strong>')
  })

  it('App marks the current sidebar view', async () => {
    storage.set('onboardingComplete', 'true')
    const { default: App } = await import('../src/renderer/src/App')
    expect(render(App, {})).toMatch(/<button[^>]*aria-current="page"[^>]*>Meetings<\/button>/)
  })

  it('LiveRecording mounts its status region before any warning arrives', async () => {
    const { LiveRecording } = await import('../src/renderer/src/components/LiveRecording')
    expect(render(LiveRecording, { onStop: () => {} })).toMatch(
      /class="transcription-degraded-banners"[^>]*role="status"/
    )
  })

  it('Settings uses one capitalization for buttons', async () => {
    const { Settings } = await import('../src/renderer/src/components/Settings')
    const markup = render(Settings, { onRerunOnboarding: () => {}, onResetApp: () => {} })
    expect(markup).toContain('>Check for Updates</button>')
  })

  it('App sidebar has Ask after Meetings and Settings at the bottom', async () => {
    storage.set('onboardingComplete', 'true')
    const { default: App } = await import('../src/renderer/src/App')
    expect(render(App, {})).toMatch(
      />Meetings<\/button><button[^>]*>Ask<\/button>[\s\S]*class="sidebar-footer"[\s\S]*aria-label="Settings"[^>]*><\/button><\/div><\/nav>/
    )
  })

  it('App shows keyboard-resizable dividers for the sidebar and meeting list', async () => {
    storage.set('onboardingComplete', 'true')
    storage.set('listWidth', '320')
    const { default: App } = await import('../src/renderer/src/App')
    const markup = render(App, {})
    expect(markup).toMatch(
      /role="separator"[^>]*aria-orientation="vertical"[^>]*aria-label="Resize sidebar"[^>]*aria-valuenow="180"[^>]*tabindex="0"/
    )
    expect(markup).toMatch(/aria-label="Resize meeting list"[^>]*aria-valuenow="320"/)
    expect(markup).toMatch(/--sidebar-width:180px;--list-width:320px/)
  })

  it('Sidebar renames a folder in place, keeping the folder icon row', async () => {
    const { Sidebar } = await import('../src/renderer/src/components/Sidebar')
    const markup = render(Sidebar, {
      view: 'meetings',
      sectionFilter: null,
      library: sampleLibrary(),
      isRecording: false,
      recordingStartedAt: null,
      onNavigate: () => {},
      settingsOpen: false,
      onOpenSettings: () => {},
      onSelectSection: () => {},
      onDeleteSection: () => {},
      renamingSectionId: 'section-1',
      onRenamingChange: () => {}
    })
    expect(markup).toMatch(
      /<div class="sidebar-folder-rename"><input class="section-rename-input"[^>]*aria-label="Folder name"/
    )
    expect(markup).not.toContain('Folder options: Hiring')
  })

  it('folder rename field is row-sized with a soft focus', () => {
    expect(readRule('.section-rename-input')).toMatch(/border:\s*1px solid var\(--color-accent\)/)
    const focus = readRule('.section-rename-input:focus-visible')
    expect(focus).toMatch(/outline:\s*none/)
    expect(focus).toMatch(/box-shadow:/)
  })

  it('folder options use an in-app menu instead of a native popup', () => {
    const appSource = readFileSync(join(__dirname, '../src/renderer/src/App.tsx'), 'utf8')
    const preloadSource = readFileSync(join(__dirname, '../src/preload/index.ts'), 'utf8')
    const sidebarSource = readFileSync(
      join(__dirname, '../src/renderer/src/components/Sidebar.tsx'),
      'utf8'
    )
    expect(appSource).not.toContain('showSectionMenu')
    expect(preloadSource).not.toContain('menu:section')
    expect(sidebarSource).toContain('role="menu"')
    expect(sidebarSource).toContain('role="menuitem"')
  })

  it('AskPage labels its question input and New chat button', async () => {
    const { AskPage } = await import('../src/renderer/src/components/AskPage')
    const markup = render(AskPage, { initialChatId: null, onOpenMeeting: () => {} })
    expect(markup).toMatch(/<textarea[^>]*aria-label="Your question"/)
    expect(markup).toMatch(/<button[^>]*class="ask-new-chat"[^>]*aria-label="New chat"/)
    expect(markup).toMatch(/<form class="ask-composer"[\s\S]*<button[^>]*aria-label="Ask"/)
    expect(markup).toContain('class="ask-suggestion"')
  })

  it('AskAnswer renders cards and numbered citations that match the sources', async () => {
    const { AskAnswer } = await import('../src/renderer/src/components/AskAnswer')
    const markup = render(AskAnswer, {
      content: 'Here is the list.\n\n**Action items**\n- Send the deck [4]\n- Book samples [2]',
      sources: [
        {
          meetingId: 'm4',
          title: 'Pricing call',
          startedAt: '2026-11-10T10:00:00.000Z',
          citation: 4
        },
        { meetingId: 'm2', title: 'Kickoff', startedAt: '2026-11-02T10:00:00.000Z', citation: 2 }
      ],
      onOpenMeeting: () => {}
    })
    expect(markup).toContain(
      '<section class="ask-card"><h3 class="ask-card-title">Action items</h3>'
    )
    expect(markup).toContain('aria-label="Source 1: Pricing call"')
    expect(markup).toContain('aria-label="Source 2: Kickoff"')
    expect(markup).not.toContain('**')
    expect(markup).not.toContain('[4]')
  })

  it('MeetingList offers Ask AI only once there is a query', async () => {
    const { MeetingList } = await import('../src/renderer/src/components/MeetingList')
    const empty = render(MeetingList, listProps())
    expect(empty).toContain('aria-label="Search meetings"')
    expect(empty).not.toContain('Ask AI')
    const typed = render(MeetingList, listProps({ searchQuery: 'pricing' }))
    expect(typed).toMatch(
      /<button[^>]*class="ask-ai-button"[^>]*title="Ask AI \(⌘↵\)"[^>]*>Ask AI<\/button>/
    )
  })

  it('MeetingList groups under plain date headings', async () => {
    const { MeetingList } = await import('../src/renderer/src/components/MeetingList')
    const markup = render(MeetingList, listProps())
    expect(markup).toMatch(/<h3 class="meeting-group-heading">[^<]+<\/h3>/)
    expect(markup).not.toContain('aria-expanded')
    expect(markup).not.toContain('meeting-section-count')
  })

  it('search field uses a soft focus and a quiet clear button', () => {
    const focus = readRule('.meeting-search input:focus-visible')
    expect(focus).toMatch(/outline:\s*none/)
    expect(focus).toMatch(/box-shadow:/)
    const cancel = readRule('.meeting-search input::-webkit-search-cancel-button')
    expect(cancel).toMatch(/appearance:\s*none/)
    expect(cancel).toMatch(/background:\s*var\(--color-text-tertiary\)/)
  })

  it('App makes the main region focusable for view changes', async () => {
    storage.set('onboardingComplete', 'true')
    const { default: App } = await import('../src/renderer/src/App')
    expect(render(App, {})).toMatch(/<main[^>]*tabindex="-1"/)
  })

  it('App shows a quick answer over the live view without unmounting it', () => {
    const source = readFileSync(join(__dirname, '../src/renderer/src/App.tsx'), 'utf8')
    expect(source).toMatch(/const showLive =\s+[^\n]*&& !quickAnswer/)
  })

  it('section headings and sidebar sections rename with F2', () => {
    for (const componentName of ['Sidebar']) {
      const source = readFileSync(
        join(__dirname, `../src/renderer/src/components/${componentName}.tsx`),
        'utf8'
      )
      expect(source, componentName).toContain("e.key === 'F2'")
    }
  })

  it('MeetingDetail has a toolbar and no back button', () => {
    const source = readFileSync(
      join(__dirname, '../src/renderer/src/components/MeetingDetail.tsx'),
      'utf8'
    )
    expect(source).not.toContain('back-button')
    expect(source).toContain('detail-toolbar')
  })

  it('MeetingDetail keeps your notes and AI notes separate, with no add buttons', () => {
    const source = readFileSync(
      join(__dirname, '../src/renderer/src/components/MeetingDetail.tsx'),
      'utf8'
    )
    expect(source).not.toContain('add-to-notes-button')
    expect(source).not.toContain('Add section')
    expect(source).not.toMatch(/my notes/i)
  })

  it('meeting list date headings are full-size and full-contrast', () => {
    const heading = readRule('.meeting-group-heading')
    expect(heading).toMatch(/font-size:\s*14px/)
    expect(heading).toMatch(/font-weight:\s*700/)
    expect(heading).toMatch(/color:\s*var\(--color-text-primary\)/)
    expect(heading).not.toMatch(/text-transform/)
  })

  it('MeetingDetail hides the AI notes column when notes have no template sections', () => {
    const source = readFileSync(
      join(__dirname, '../src/renderer/src/components/MeetingDetail.tsx'),
      'utf8'
    )
    expect(source).toMatch(/notes\.sections\.length === 0/)
  })

  it('MeetingDetail toggles tags through the library instead of writing them itself', () => {
    const source = readFileSync(
      join(__dirname, '../src/renderer/src/components/MeetingDetail.tsx'),
      'utf8'
    )
    expect(source).not.toContain('setMeetingTags')
  })
})

describe('document and source text', () => {
  const rendererSources = [
    'App.tsx',
    ...[
      'AskPage',
      'AudioSetup',
      'LiveRecording',
      'MeetingCard',
      'MeetingDetail',
      'MeetingList',
      'NoteLinesEditor',
      'OverlayRecording',
      'QuickAnswerPane',
      'Settings',
      'Sidebar',
      'TagPicker',
      'TemplateEditor'
    ].map((componentName) => `components/${componentName}.tsx`)
  ].map((relativePath) => ({
    relativePath,
    source: readFileSync(join(__dirname, '../src/renderer/src', relativePath), 'utf8')
  }))

  it('declares the document language', () => {
    const indexHtml = readFileSync(join(__dirname, '../src/renderer/index.html'), 'utf8')
    expect(indexHtml).toMatch(/<html[^>]*lang="en"/)
  })

  it('uses the ellipsis character and curly quotes in rendered text', () => {
    for (const { relativePath, source } of rendererSources) {
      expect(source, relativePath).not.toMatch(/\.\.\.(['"`<]|\s*$)/m)
      expect(source, relativePath).not.toMatch(/match "\{/)
    }
  })

  it('confirms destructive actions with a native dialog that names the action', () => {
    for (const { relativePath, source } of rendererSources) {
      expect(source, relativePath).not.toContain('window.confirm(')
    }
  })
})
