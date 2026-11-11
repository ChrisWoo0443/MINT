import { useCallback, useEffect, useState } from 'react'
import type { TagDefinition } from '../../../shared/api-types'
import { assignSection, removeSectionAssignments, type CustomSection } from './meeting-groups'

export interface LibraryMeeting {
  id: string
  title: string
  startedAt: string
  endedAt: string | null
  status: string
  tags?: string[]
}

export interface Library {
  meetings: LibraryMeeting[]
  tags: TagDefinition[]
  customSections: CustomSection[]
  sectionAssignments: Record<string, string>
  sectionNames: Record<string, string>
  collapsed: Record<string, boolean>
  reload: () => Promise<void>
  removeMeeting: (meetingId: string) => void
  toggleTag: (meetingId: string, tagId: string) => Promise<void>
  moveMeeting: (meetingId: string, target: string | null) => void
  addSection: () => string
  renameSection: (sectionId: string, name: string) => void
  deleteSection: (sectionId: string) => void
  toggleCollapse: (section: string) => void
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

function saveJson(key: string, value: unknown): void {
  localStorage.setItem(key, JSON.stringify(value))
}

// State setter that also persists the next value under a localStorage key.
function usePersistedState<T>(key: string, fallback: T): [T, (update: (previous: T) => T) => void] {
  const [value, setValue] = useState<T>(() => loadJson(key, fallback))
  const update = useCallback(
    (updater: (previous: T) => T) =>
      setValue((previous) => {
        const next = updater(previous)
        saveJson(key, next)
        return next
      }),
    [key]
  )
  return [value, update]
}

export function useLibrary(): Library {
  const [meetings, setMeetings] = useState<LibraryMeeting[]>([])
  const [tags, setTags] = useState<TagDefinition[]>([])
  const [collapsed, updateCollapsed] = usePersistedState<Record<string, boolean>>(
    'collapsedSections',
    {}
  )
  const [sectionNames, updateSectionNames] = usePersistedState<Record<string, string>>(
    'sectionNames',
    {}
  )
  const [customSections, updateCustomSections] = usePersistedState<CustomSection[]>(
    'customSections',
    []
  )
  const [sectionAssignments, updateSectionAssignments] = usePersistedState<Record<string, string>>(
    'sectionAssignments',
    {}
  )

  const reload = useCallback(async (): Promise<void> => {
    const [meetingsData, tagsData] = await Promise.all([
      window.mintAPI.listMeetings(),
      window.mintAPI.getTags()
    ])
    setMeetings(meetingsData)
    setTags(tagsData)
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reload()
  }, [reload])

  const removeMeeting = (meetingId: string): void => {
    setMeetings((previous) => previous.filter((meeting) => meeting.id !== meetingId))
    updateSectionAssignments((previous) => assignSection(previous, meetingId, null))
  }

  const toggleTag = async (meetingId: string, tagId: string): Promise<void> => {
    const meeting = meetings.find((candidate) => candidate.id === meetingId)
    if (!meeting) return
    const currentTags = meeting.tags ?? []
    const newTags = currentTags.includes(tagId)
      ? currentTags.filter((existingTagId) => existingTagId !== tagId)
      : [...currentTags, tagId]
    await window.mintAPI.setMeetingTags(meetingId, newTags)
    setMeetings((previous) =>
      previous.map((candidate) =>
        candidate.id === meetingId ? { ...candidate, tags: newTags } : candidate
      )
    )
  }

  const moveMeeting = (meetingId: string, target: string | null): void =>
    updateSectionAssignments((previous) => assignSection(previous, meetingId, target))

  const addSection = (): string => {
    const newSection: CustomSection = { id: `section-${Date.now()}`, name: 'New Section' }
    updateCustomSections((previous) => [...previous, newSection])
    return newSection.id
  }

  const renameSection = (sectionId: string, name: string): void => {
    const trimmed = name.trim()
    if (customSections.some((section) => section.id === sectionId)) {
      if (!trimmed) return
      updateCustomSections((previous) =>
        previous.map((section) =>
          section.id === sectionId ? { ...section, name: trimmed } : section
        )
      )
      return
    }
    updateSectionNames((previous) => {
      const next = { ...previous }
      if (!trimmed || trimmed === sectionId) delete next[sectionId]
      else next[sectionId] = trimmed
      return next
    })
  }

  const deleteSection = (sectionId: string): void => {
    updateCustomSections((previous) => previous.filter((section) => section.id !== sectionId))
    updateSectionAssignments((previous) => removeSectionAssignments(previous, sectionId))
  }

  const toggleCollapse = (section: string): void =>
    updateCollapsed((previous) => ({ ...previous, [section]: !previous[section] }))

  return {
    meetings,
    tags,
    customSections,
    sectionAssignments,
    sectionNames,
    collapsed,
    reload,
    removeMeeting,
    toggleTag,
    moveMeeting,
    addSection,
    renameSection,
    deleteSection,
    toggleCollapse
  }
}
