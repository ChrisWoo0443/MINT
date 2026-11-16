<p align="center">
  <img src="resources/icon.png" alt="MINT" width="128" height="128">
</p>

<h1 align="center">MINT</h1>

<p align="center">
  <strong>Meeting Intelligence Notes &amp; Transcription</strong>
</p>

<p align="center">
  A macOS desktop app that captures audio during meetings, transcribes in real time, and generates structured notes with AI.
</p>

<p align="center">
  <a href="#"><img src="https://img.shields.io/badge/platform-macOS-blue?style=flat-square" alt="macOS"></a>
  <a href="#"><img src="https://img.shields.io/badge/electron-39-47848F?style=flat-square&amp;logo=electron&amp;logoColor=white" alt="Electron"></a>
  <a href="#"><img src="https://img.shields.io/badge/react-19-61DAFB?style=flat-square&amp;logo=react&amp;logoColor=white" alt="React"></a>
  <a href="#"><img src="https://img.shields.io/badge/typescript-5.9-3178C6?style=flat-square&amp;logo=typescript&amp;logoColor=white" alt="TypeScript"></a>
</p>

---

## Overview

MINT records meetings with a single click. It captures your **microphone** and **system audio** as separate streams and transcribes them in real time, by default with local [Whisper](https://github.com/ggerganov/whisper.cpp) on your Mac, or optionally with [Deepgram](https://deepgram.com). You can write your own notes while the meeting runs, then generate structured notes with OpenAI, Anthropic, Google Gemini, a local [Ollama](https://ollama.com) model, or any OpenAI-compatible endpoint.

Everything is stored locally on your machine as Markdown files. There is no MINT server, no account, and no telemetry. A setup with local Whisper and Ollama needs no API key.

Limits to know about: transcription is English-only, the far side of a call is a single "Meeting Users" stream with no per-speaker labels, MINT is built from source only (no prebuilt download), and API keys are stored in plain text in the app's settings.

## Features

- **Dual audio capture** — Records microphone and system audio simultaneously as separate streams
- **Local transcription by default** — Whisper runs on your Mac (English-only models, from 75 MB to 1.5 GB); Deepgram is an optional cloud provider
- **Live view** — Live transcript, level meters for your mic and the meeting audio, and a panel to write your own notes while recording
- **Your notes, woven in** — Each line you write is kept as written, with 1-3 detail bullets from the transcript added under it
- **Note templates** — Six built-in templates (General, 1:1, Standup, Sales call, Interview, Lecture) plus your own custom templates
- **Five AI providers** — OpenAI, Anthropic, Google Gemini, Ollama (local), or a custom OpenAI-compatible endpoint
- **Ask across meetings** — Ask a question and get an answer from your transcripts and notes, with numbered sources that open the meeting
- **Local-first storage** — Meetings saved as Markdown files in a folder on your Mac
- **Organisation** — Date groups (Today, Yesterday, Previous 7 days, then months), folders, and drag-and-drop to move meetings into folders
- **Color tags** — Four colored tags with names you can change
- **Search** — Search titles, transcripts, AI notes and your notes
- **Export** — Copy to clipboard, save as Markdown, or save as PDF
- **Floating record pill and mini recorder** — Start and stop from the meetings view, and see a small always-on-top recorder when MINT is in the background
- **Zoom detection** — A notification when a Zoom call starts; nothing records until you click it
- **Keyboard shortcuts** — Record, search and switch between Meetings, Ask and Settings
- **Light and dark themes** — Follows the system appearance
- **Update check** — Settings tells you when a newer version is on GitHub; it never installs anything

## How It Works

```
┌─────────────┐     ┌──────────────┐     ┌─────────────┐     ┌──────────────┐
│  Microphone  │────▶│              │────▶│  Whisper    │────▶│              │
│   (16kHz)    │     │   Electron   │     │  (local) or │     │  Live        │
│              │     │   Main       │     │  Deepgram   │     │  Transcript  │
│ System Audio │────▶│   Process    │────▶│  (nova-2)   │────▶│              │
│   (16kHz)    │     │              │     │             │     │              │
└─────────────┘     └──────────────┘     └─────────────┘     └──────┬───────┘
                                                                     │
                                                                     ▼
                                                              ┌──────────────┐
                                                              │  OpenAI /    │
                                                              │  Anthropic / │
                                                              │  Gemini /    │
                                                              │  Ollama /    │
                                                              │  Custom      │
                                                              │  ──────────  │
                                                              │  Notes and   │
                                                              │  Ask         │
                                                              └──────────────┘
```

1. **Start recording** — Press ⌘R or click the record pill
2. **Audio capture** — Mic audio via the Web Audio API in the preload script, system audio via [AudioTee](https://github.com/makeusabrew/audiotee) in the main process (macOS 14.2+), both at 16kHz linear16 PCM. If system audio cannot start, recording continues with the mic only.
3. **Streaming transcription** — Two separate transcription streams, local Whisper by default or Deepgram WebSockets (mic labeled with your display name, system audio labeled "Meeting Users")
4. **Live display** — Transcript lines appear with speaker and timestamp; you can type your own notes next to them
5. **Stop & save** — The transcript is saved as Markdown in your storage folder
6. **Generate notes** — Pick a template and generate notes on demand with your chosen AI provider

## Install

MINT is distributed as source. You build it yourself. There is no prebuilt download and the app is not signed or notarized; apps you build locally aren't quarantined, so Gatekeeper normally leaves them alone.

### Prerequisites

- **macOS 14.2 or later** on Apple Silicon (14.2 is needed for system audio capture)
- **[Node.js](https://nodejs.org/)** 20.19+ or 22.12+ (the build tooling does not support 21 or 23)
- **Git**

No API key is required. With local Whisper and Ollama (or a custom endpoint on localhost) MINT works with no keys. Keys are only needed for the cloud providers you choose to use; see [API Keys](#api-keys).

### Build and install

```bash
git clone https://github.com/ChrisWoo0443/MINT.git
cd MINT
npm install
npm run build:mac
```

When the build finishes, open the generated `.dmg` in `dist/` and drag **MINT** into your Applications folder. Launch it from Launchpad or Spotlight. macOS will ask for microphone access the first time you record. If the other side of a call never shows up in the transcript, check that MINT is allowed to record system audio in System Settings → Privacy & Security.

To update later, `git pull` and re-run `npm run build:mac`. Packaged builds check GitHub for newer tags and show the result in Settings → Updates; they never download or install anything. You can turn the check off there.

### API Keys

You do not need a `.env` file or any manual configuration. Keys are optional and are entered in the app's **Settings** dialog (⌘3):

1. **Transcription** — A Deepgram API key, only if you choose Deepgram instead of local Whisper
2. **AI Provider** — An API key for OpenAI, Anthropic or Google Gemini, only if you choose one of them. Ollama needs no key (its URL must be localhost), and a custom OpenAI-compatible endpoint has an optional key.

Keys are stored in plain text in the app's local settings (not the macOS Keychain) and are sent only to the provider they belong to. "Reset All Settings" clears them.

## Development

```bash
# Clone the repository
git clone https://github.com/ChrisWoo0443/MINT.git
cd MINT

# Install dependencies
npm install

# Start with hot reload
npm run dev
```

### Build

```bash
npm run build:mac    # Build macOS DMG
```

The packaged `.dmg` will be in the `dist/` directory.

## Usage

### First Launch

On first launch, MINT asks for your **name** (used to label your mic audio in transcripts, default "You") and a **storage folder** (defaults to `~/Documents/MINT`). In 1.4 a different folder is only used until you quit MINT; after a relaunch it goes back to the default, so stay with the default for now. Headphones are recommended; without them your microphone may pick up speaker audio and cause duplicate transcriptions.

Onboarding does not download a Whisper model. Before your first local recording, open Settings → Transcription and press **Download** (the default `small.en` model is 466 MB). Otherwise recording does not start and MINT shows "Unable to start recording. Check microphone access and your transcription settings, then try again." To use Deepgram instead, add a key there.

### Recording a Meeting

1. Press ⌘R or click **Start recording** on the floating pill
2. Watch the live transcript and level meters, and type your own notes in the **Your notes** panel, one note per line
3. Switch to other meetings while it runs; when MINT is in the background a small mini recorder stays on top of your screen
4. Press ⌘R again or click **Stop** when the meeting ends
5. Open the meeting from the list to view the transcript

If Zoom is running, MINT can show a notification when a call starts. Clicking it starts a recording. Other meeting apps are not detected.

### Generating Notes

Open a completed meeting, choose a template, and click **Generate Notes** (or **Regenerate Notes**). MINT sends the transcript to your configured AI provider. The **Summary** tab shows **Your notes** first, then the **AI notes**.

- If you wrote notes, each of your lines is kept as written, in your order, with 1-3 detail bullets from the transcript under it (or "Not discussed in the meeting"). The template sections follow.
- If you edit a line after generating, its details are marked "Out of date — regenerate to update".
- Templates and their sections: General (Summary, Decisions, Action Items), 1:1 (Wins, Blockers, Feedback, Action Items), Standup (Yesterday, Today, Blockers), Sales call (Customer Needs, Objections, Pricing Discussed, Next Steps), Interview (Candidate Background, Strengths, Concerns, Recommendation), Lecture (Key Concepts, Details, Questions to Review).
- Create your own in Settings → Note Templates. Built-in templates can be duplicated, custom ones can be edited and deleted.
- Regenerating overwrites `notes.md`. Your notes are kept.

### Ask

Open **Ask** (⌘2) to question all your meetings. Answers cite sources as numbered buttons that open the meeting. Chats are saved and can be renamed or deleted. You can also type in the meetings search field and click **Ask AI** (or press ⌘↵) for a quick answer. Ask picks the 15 meetings that best match your question by keyword (not embeddings), so very broad questions may miss some meetings.

### Organizing Meetings

- Meetings are grouped by date: Today, Yesterday, Previous 7 days, then by month
- Create **folders** with the + button in the sidebar and drag meetings onto them. A folder is a filter and a meeting is in at most one. Deleting a folder does not delete its meetings.
- **Tag meetings** with four colored labels, and rename the tags in Settings → Tags
- **Rename** folders and chats by double-clicking them, and meetings by clicking the title in the detail pane; all three can also be renamed from the ⋯ or right-click menu
- **Search** with ⌘F across titles, transcripts, AI notes and your notes
- **Export** from the toolbar or the meeting menu: Copy to Clipboard, Save as Markdown, or Save as PDF

### Keyboard Shortcuts

| Keys         | Action                                                           |
| ------------ | ---------------------------------------------------------------- |
| ⌘R           | Start or stop recording                                          |
| ⌘F           | Search                                                           |
| ⌘1 / ⌘2 / ⌘3 | Meetings / Ask / Settings                                        |
| ↑ / ↓        | Previous or next meeting                                         |
| Delete       | Delete the selected meeting (asks first)                         |
| ⌘↵           | In the search field: ask AI                                      |
| ↵ / ⇧↵       | In Ask: send / new line                                          |
| F2           | Rename the focused folder                                        |
| Esc          | Close a quick answer, clear the search, close Settings and menus |

### Settings

Open settings from the gear in the sidebar or with ⌘3. The sections, in order:

| Section           | Description                                                                      |
| ----------------- | -------------------------------------------------------------------------------- |
| Profile           | Display name shown on mic transcripts                                            |
| Audio             | Select the microphone                                                            |
| Transcription     | Local Whisper (model select and download) or Deepgram (API key)                  |
| AI Provider       | OpenAI, Anthropic, Google Gemini, Ollama or Custom (provider, key or URL, model) |
| Note Templates    | Built-in and custom templates, and the default template                          |
| Tags              | Rename the four color tags                                                       |
| Storage           | Change where meetings are saved                                                  |
| Meeting detection | Turn Zoom detection on or off                                                    |
| Updates           | Current version, check for updates, automatic check                              |
| Reset             | Re-run onboarding, or reset all settings (meetings stay in your folder)          |

## Local Storage

MINT stores meetings as plain files with no database:

```
~/Documents/MINT/
├── 2026-05-08T21-57-18_team-sync/
│   ├── metadata.json       # Title, status, dates, tags, template
│   ├── transcript.md       # [MM:SS] **Speaker**: text
│   ├── my-notes.md         # Your note lines, one per line
│   └── notes.md            # Generated notes (after you generate)
├── 2026-05-09T10-00-03_weekly-sync/
│   └── ...
├── tags.json               # The four tag names and colors
├── templates.json          # Your custom note templates
└── chats.json              # Ask conversations
```

Meeting folders are named `<date>T<time>_<title-slug>`. `my-notes.md` appears when you type a note and `notes.md` when you generate notes. Transcripts and notes are standard Markdown, so you can open them in any text editor or back them up however you like.

Not stored in this folder: downloaded Whisper models, and settings (API keys, folders, pane widths), which live in the app's own data folder.

## Privacy

There is no telemetry, analytics, account or MINT server. What MINT can talk to:

- **Deepgram** — only with the Deepgram provider, while recording (mic and system audio)
- **Hugging Face** — only when you press Download for a Whisper model
- **OpenAI, Anthropic, Google Gemini** — only if selected, for notes, Ask and listing models (transcript, notes and your question)
- **Ollama or a custom endpoint** — only if selected; stays on your Mac if it is on localhost
- **GitHub** — the update check, shortly after launch and every 6 hours; can be turned off in Settings → Updates

With local Whisper, Ollama and the model already downloaded, the update check is the only network request.

## Tech Stack

| Layer         | Technology                                                                                                                                                           |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Desktop       | [Electron](https://www.electronjs.org/) 39                                                                                                                           |
| Frontend      | [React](https://react.dev/) 19 + TypeScript 5.9                                                                                                                      |
| Build         | [electron-vite](https://electron-vite.org/) + [Vite](https://vite.dev/) 7                                                                                            |
| Transcription | Local Whisper via [smart-whisper](https://github.com/JacobLinCool/smart-whisper) (default), [Deepgram](https://deepgram.com/) nova-2 (optional, streaming WebSocket) |
| Notes and Ask | OpenAI, Anthropic, Google Gemini, Ollama, or a custom OpenAI-compatible endpoint                                                                                     |
| System Audio  | [AudioTee](https://github.com/makeusabrew/audiotee)                                                                                                                  |
| Validation    | [Zod](https://zod.dev/) schemas for every IPC payload                                                                                                                |
| Packaging     | [electron-builder](https://www.electron.build/) (DMG)                                                                                                                |

## Architecture

```
src/
├── main/                        # Electron main process
│   ├── index.ts                 # Window creation, app lifecycle
│   ├── ipc-handlers.ts          # IPC orchestration for recording lifecycle
│   ├── ipc-schemas.ts           # Zod schemas for IPC payloads
│   └── services/
│       ├── audiotee.ts          # System audio capture (macOS)
│       ├── transcription.ts     # Transcription service interface
│       ├── local-whisper.ts     # Local Whisper transcription
│       ├── deepgram.ts          # Streaming WebSocket transcription
│       ├── notes-generator.ts   # Note generation
│       ├── ai-client.ts         # AI provider clients
│       ├── ask-meetings.ts      # Ask across meetings
│       ├── export.ts            # Clipboard, Markdown and PDF export
│       ├── meeting-detector.ts  # Zoom detection
│       ├── update-checker.ts    # GitHub tag check
│       └── local-storage.ts     # File-based meeting storage
├── preload/
│   └── index.ts                 # Context bridge + mic audio pipeline
├── shared/                      # Types, note templates, woven notes
└── renderer/src/
    ├── App.tsx                  # Root component, three-pane layout
    ├── components/
    │   ├── AudioSetup.tsx       # Onboarding flow
    │   ├── LiveRecording.tsx    # Live transcript, meters, your notes
    │   ├── RecordPill.tsx       # Floating record pill
    │   ├── OverlayRecording.tsx # Mini recorder
    │   ├── Sidebar.tsx          # Meetings, Ask, folders, settings
    │   ├── MeetingList.tsx      # Date-grouped meeting list
    │   ├── MeetingDetail.tsx    # Summary + transcript tabs
    │   ├── NoteLinesEditor.tsx  # Your notes editor
    │   ├── AskPage.tsx          # Ask across meetings
    │   ├── SettingsDialog.tsx   # Settings dialog
    │   └── TagPicker.tsx        # Color tag selector
    └── styles/global.css        # Light and dark themes
```

## Contributing

Contributions are welcome. For non-trivial changes, please open an issue first so we can align on scope before you write code.

Quick start:

```bash
git clone https://github.com/ChrisWoo0443/MINT.git
cd MINT
npm install
npm run dev
```

Before opening a PR, run `npm run typecheck`, `npm run lint`, and `npm test`. See [CONTRIBUTING.md](CONTRIBUTING.md) for the full guide — dev setup, commit conventions, code style, and what's in/out of scope.

Bug reports and feature requests use the templates in [.github/ISSUE_TEMPLATE](.github/ISSUE_TEMPLATE).

## License

This project is licensed under the MIT License. See [LICENSE](LICENSE) for details.
