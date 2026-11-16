import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BUILT_IN_TEMPLATES } from '../src/shared/note-templates'

const websiteDir = join(__dirname, '../website')
const readSiteFile = (relativePath: string): string =>
  readFileSync(join(websiteDir, relativePath), 'utf8')

const stylesheet = readSiteFile('assets/styles.css')
const pages: Record<string, string> = {
  'index.html': readSiteFile('index.html'),
  'docs.html': readSiteFile('docs.html')
}
const pageNames = Object.keys(pages)
const packageVersion: string = JSON.parse(
  readFileSync(join(__dirname, '../package.json'), 'utf8')
).version
const majorMinor = packageVersion.split('.').slice(0, 2).join('.')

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

const visibleText = (html: string): string =>
  html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')

const idsOf = (html: string): Set<string> =>
  new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]))

describe('website stylesheet', () => {
  it.each(['gradient(', 'backdrop-filter', 'text-shadow', '@import', '@font-face'])(
    'does not use %s',
    (bannedEffect) => {
      expect(stylesheet).not.toContain(bannedEffect)
    }
  )

  it('uses no serif typefaces', () => {
    expect(stylesheet).not.toMatch(/(?<!sans-)\bserif\b|\bGeorgia\b|\bTimes\b/)
  })

  it('gates every animation and transition behind prefers-reduced-motion', () => {
    const ungatedCss = stripReducedMotionBlocks(stylesheet)
    expect(ungatedCss).not.toMatch(/\banimation(-name)?:/)
    expect(ungatedCss).not.toMatch(/\btransition(-property)?:/)
    expect(ungatedCss).not.toMatch(/scroll-behavior:\s*smooth/)
  })

  it('has a dark theme and loads nothing from another host', () => {
    expect(stylesheet).toContain('@media (prefers-color-scheme: dark)')
    expect(stylesheet).not.toMatch(/url\(\s*['"]?(https?:)?\/\//)
  })
})

describe.each(pageNames)('website %s', (pageName) => {
  const html = pages[pageName]

  it('follows the system light and dark setting', () => {
    expect(html).toMatch(/<meta\s+name="color-scheme"\s+content="light dark"/)
  })

  it('loads nothing from another host', () => {
    const resourceTags =
      html.match(/<(?:link|script|img|source|iframe|video|audio)\b[^>]*>/gi) ?? []
    const thirdParty = resourceTags.filter(
      (tag) => /\b(?:src|href)="(?:https?:)?\/\//i.test(tag) && !/rel="canonical"/i.test(tag)
    )
    expect(thirdParty).toEqual([])
  })

  it('has no inline event handlers', () => {
    expect(html).not.toMatch(/<[^>]+\son[a-z]+="/i)
  })

  it('links only to anchors that exist', () => {
    const brokenLinks: string[] = []
    for (const [, href] of html.matchAll(/\shref="([^"]*)"/g)) {
      if (/^(https?:|mailto:)/.test(href) || !href.includes('#')) continue
      const [targetPage, anchor] = href.split('#')
      const targetHtml = pages[targetPage || pageName]
      if (!anchor || !targetHtml || !idsOf(targetHtml).has(anchor)) brokenLinks.push(href)
    }
    expect(brokenLinks).toEqual([])
  })

  it('has no duplicate ids', () => {
    const allIds = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1])
    expect(allIds.filter((id, index) => allIds.indexOf(id) !== index)).toEqual([])
  })

  it('shows only the current app version', () => {
    const versionLabels = [...visibleText(html).matchAll(/\bv(\d+\.\d+)(?:\.\d+)?\b/g)]
    expect(versionLabels.filter((match) => match[1] !== majorMinor)).toEqual([])
  })

  it('avoids filler words', () => {
    const fillerWords =
      /\b(seamless(ly)?|powerful|effortless(ly)?|supercharge|unlock|elevate|game-changing|next-generation|revolutionary|cutting-edge|intelligent)\b/i
    expect(visibleText(html)).not.toMatch(fillerWords)
  })

  it('makes no claim the code contradicts', () => {
    const text = visibleText(html)
    expect(text).not.toMatch(/calendar/i)
    expect(text).not.toMatch(/audio:chunk:system/)
    expect(text).not.toMatch(/JSON mode|structured[- ]output/i)
    expect(text).not.toMatch(/\btray\b/i)
  })
})

describe('website landing page', () => {
  it('states the current version', () => {
    expect(visibleText(pages['index.html'])).toContain(`v${majorMinor}`)
  })

  it('shows woven notes without JavaScript', () => {
    expect(pages['index.html']).toMatch(/class="[^"]*\bnote-line-details\b/)
  })

  const landingHtml = pages['index.html']

  it('tells one meeting as six chapters, in order', () => {
    const chapterHeadings = [
      ...landingHtml.matchAll(
        /<h2[^>]*class="[^"]*\bchapter-heading\b[^"]*"[^>]*>([\s\S]*?)<\/h2>/g
      )
    ].map((headingMatch) => visibleText(headingMatch[1]).replace(/\s+/g, ' ').trim())
    expect(chapterHeadings).toEqual([
      'It offers to record.',
      'It hears both sides.',
      'You write the lines.',
      'It fills in the rest.',
      'Ask it afterwards.',
      'It’s just a folder.'
    ])
  })

  it('quotes the Zoom notification exactly as the app sends it', () => {
    const handlerSource = readFileSync(join(__dirname, '../src/main/ipc-handlers.ts'), 'utf8')
    const notificationSource = handlerSource.match(/new Notification\(\{([\s\S]*?)\}\)/)?.[1] ?? ''
    const notificationTitle = notificationSource.match(/title: '([^']+)'/)?.[1]
    const notificationBody = notificationSource.match(/body: '([^']+)'/)?.[1]
    expect(notificationTitle).toBeTruthy()
    expect(notificationBody).toBeTruthy()
    expect(visibleText(landingHtml)).toContain(notificationTitle)
    expect(visibleText(landingHtml)).toContain(notificationBody)
  })

  it('puts the working app window after the last chapter', () => {
    expect(landingHtml.lastIndexOf('chapter-heading')).toBeGreaterThan(-1)
    expect(landingHtml.indexOf('id="app-window"')).toBeGreaterThan(
      landingHtml.lastIndexOf('chapter-heading')
    )
  })

  it('lists every destination in the privacy section without a table', () => {
    const privacySection =
      landingHtml.match(/<section[^>]*id="privacy"[\s\S]*?<\/section>/)?.[0] ?? ''
    const privacyText = visibleText(privacySection)
    const missingDestinations = [
      'Deepgram',
      'Hugging Face',
      'OpenAI',
      'Anthropic',
      'Google Gemini',
      'Ollama',
      'custom endpoint',
      'GitHub'
    ].filter((destination) => !privacyText.includes(destination))
    expect(missingDestinations).toEqual([])
    expect(landingHtml).not.toMatch(/<table\b/)
  })
})

describe('website docs', () => {
  const docsText = visibleText(pages['docs.html'])

  it('names every built-in note template', () => {
    const missingTemplates = BUILT_IN_TEMPLATES.map((template) => template.name).filter(
      (templateName) => !docsText.includes(templateName)
    )
    expect(missingTemplates).toEqual([])
  })

  it.each(['OpenAI', 'Anthropic', 'Google Gemini', 'Ollama', 'OpenAI-compatible'])(
    'covers the %s provider',
    (providerLabel) => {
      expect(docsText).toContain(providerLabel)
    }
  )

  it.each([
    'metadata.json',
    'transcript.md',
    'my-notes.md',
    'notes.md',
    'tags.json',
    'templates.json',
    'chats.json'
  ])('documents %s', (fileName) => {
    expect(docsText).toContain(fileName)
  })

  it.each(['⌘R', '⌘F', '⌘1', '⌘2', '⌘3'])('documents the %s shortcut', (shortcutKeys) => {
    expect(docsText.replace(/\s+/g, '')).toContain(shortcutKeys)
  })
})
