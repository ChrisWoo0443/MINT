import { useEffect, useState } from 'react'
import type { NoteTemplate, SectionFormat, TemplateSection } from '../../../shared/api-types'
import { BUILT_IN_TEMPLATES, DEFAULT_TEMPLATE_ID } from '../../../shared/note-templates'

const FORMAT_OPTIONS: { value: SectionFormat; label: string }[] = [
  { value: 'paragraph', label: 'Paragraph' },
  { value: 'bullets', label: 'Bullets' },
  { value: 'tasks', label: 'Tasks' }
]

const SAVE_FAILED_MESSAGE = 'Couldn’t save templates. Try again.'

export function TemplateEditor(): React.JSX.Element {
  const [templates, setTemplates] = useState<NoteTemplate[]>(BUILT_IN_TEMPLATES)
  const [editing, setEditing] = useState<NoteTemplate | null>(null)
  const [defaultTemplateId, setDefaultTemplateId] = useState(
    () => localStorage.getItem('defaultTemplateId') || DEFAULT_TEMPLATE_ID
  )
  const [saveError, setSaveError] = useState<string | null>(null)

  useEffect(() => {
    window.mintAPI
      .listTemplates()
      .then(setTemplates)
      .catch(() => setSaveError('Couldn’t load your templates. Reopen Settings to try again.'))
  }, [])

  const persistUserTemplates = async (allTemplates: NoteTemplate[]): Promise<void> => {
    await window.mintAPI.saveTemplates(allTemplates.filter((template) => !template.builtIn))
    setTemplates(allTemplates)
  }

  const handleDuplicate = (source: NoteTemplate): void => {
    setEditing({
      // eslint-disable-next-line react-hooks/purity -- event handler, not render
      id: `custom-${Date.now()}`,
      name: `${source.name} copy`,
      instructions: source.instructions,
      sections: source.sections.map((section) => ({ ...section }))
    })
  }

  const handleDelete = async (template: NoteTemplate): Promise<void> => {
    const confirmed = await window.mintAPI.confirm({
      message: `Delete the template “${template.name}”?`,
      detail: 'Meetings keep their existing notes. This cannot be undone.',
      confirmLabel: 'Delete Template'
    })
    if (!confirmed) return
    try {
      await persistUserTemplates(templates.filter((item) => item.id !== template.id))
    } catch {
      setSaveError(SAVE_FAILED_MESSAGE)
      return
    }
    setSaveError(null)
    if (defaultTemplateId === template.id) handleDefaultChange(DEFAULT_TEMPLATE_ID)
  }

  const handleDefaultChange = (templateId: string): void => {
    setDefaultTemplateId(templateId)
    localStorage.setItem('defaultTemplateId', templateId)
  }

  const handleSave = async (): Promise<void> => {
    if (!editing) return
    if (
      !editing.name.trim() ||
      editing.sections.length === 0 ||
      editing.sections.some((section) => !section.title.trim())
    ) {
      setSaveError('Add a name and at least one section, and give every section a title.')
      return
    }
    setSaveError(null)
    const exists = templates.some((template) => template.id === editing.id)
    try {
      await persistUserTemplates(
        exists
          ? templates.map((template) => (template.id === editing.id ? editing : template))
          : [...templates, editing]
      )
    } catch {
      setSaveError(SAVE_FAILED_MESSAGE)
      return
    }
    setEditing(null)
  }

  const updateSection = (index: number, changes: Partial<TemplateSection>): void => {
    if (!editing) return
    setEditing({
      ...editing,
      sections: editing.sections.map((section, sectionIndex) =>
        sectionIndex === index ? { ...section, ...changes } : section
      )
    })
  }

  const moveSection = (index: number, offset: -1 | 1): void => {
    if (!editing) return
    const sections = [...editing.sections]
    const target = index + offset
    if (target < 0 || target >= sections.length) return
    ;[sections[index], sections[target]] = [sections[target], sections[index]]
    setEditing({ ...editing, sections })
  }

  return (
    <section className="settings-card">
      <h3>Note Templates</h3>
      <p className="settings-hint">Templates shape the sections of your AI notes.</p>
      <ul className="template-list">
        {templates.map((template) => (
          <li key={template.id} className="template-row">
            <span className="template-name">
              {template.name}
              {template.builtIn && <span className="pill">Built-in</span>}
              {template.id === defaultTemplateId && (
                <span className="pill pill-accent">Default</span>
              )}
            </span>
            <span className="template-section-count">
              {template.sections.length} section{template.sections.length === 1 ? '' : 's'}
            </span>
            {template.builtIn ? (
              <button
                type="button"
                className="ghost-button"
                onClick={() => handleDuplicate(template)}
              >
                Duplicate
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="ghost-button"
                  aria-label={`Edit ${template.name}`}
                  onClick={() => setEditing(template)}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="ghost-button ghost-danger"
                  aria-label={`Delete ${template.name}`}
                  onClick={() => handleDelete(template)}
                >
                  Delete
                </button>
              </>
            )}
          </li>
        ))}
      </ul>

      <div className="field">
        <label htmlFor="default-template">Default template</label>
        <select
          id="default-template"
          value={defaultTemplateId}
          onChange={(e) => handleDefaultChange(e.target.value)}
        >
          {templates.map((template) => (
            <option key={template.id} value={template.id}>
              {template.name}
            </option>
          ))}
        </select>
      </div>

      {editing && (
        <div className="template-editor">
          <p className="template-editor-heading">Edit template</p>
          <div className="field">
            <label htmlFor="template-name">Template name</label>
            <input
              id="template-name"
              type="text"
              value={editing.name}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="template-instructions">Instructions</label>
            <textarea
              id="template-instructions"
              className="template-instructions"
              rows={3}
              value={editing.instructions}
              onChange={(e) => setEditing({ ...editing, instructions: e.target.value })}
              placeholder="e.g., Focus on technical decisions and deadlines."
            />
          </div>
          {editing.sections.map((section, index) => (
            <fieldset key={index} className="template-section">
              <legend>Section {index + 1}</legend>
              <div className="template-section-grid">
                <div className="field">
                  <label htmlFor={`section-title-${index}`}>Section title</label>
                  <input
                    id={`section-title-${index}`}
                    type="text"
                    value={section.title}
                    onChange={(e) => updateSection(index, { title: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label htmlFor={`section-format-${index}`}>Format</label>
                  <select
                    id={`section-format-${index}`}
                    value={section.format}
                    onChange={(e) =>
                      updateSection(index, { format: e.target.value as SectionFormat })
                    }
                  >
                    {FORMAT_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="field">
                <label htmlFor={`section-description-${index}`}>Description</label>
                <input
                  id={`section-description-${index}`}
                  type="text"
                  value={section.description}
                  onChange={(e) => updateSection(index, { description: e.target.value })}
                />
              </div>
              <div className="template-section-actions">
                <button
                  type="button"
                  className="ghost-button"
                  disabled={index === 0}
                  aria-label={`Move section ${index + 1} up`}
                  onClick={() => moveSection(index, -1)}
                >
                  Move up
                </button>
                <button
                  type="button"
                  className="ghost-button"
                  disabled={index === editing.sections.length - 1}
                  aria-label={`Move section ${index + 1} down`}
                  onClick={() => moveSection(index, 1)}
                >
                  Move down
                </button>
                <button
                  type="button"
                  className="ghost-button ghost-danger"
                  aria-label={`Remove section ${index + 1}`}
                  onClick={() =>
                    setEditing({
                      ...editing,
                      sections: editing.sections.filter((_, sectionIndex) => sectionIndex !== index)
                    })
                  }
                >
                  Remove
                </button>
              </div>
            </fieldset>
          ))}
          <div className="template-editor-footer">
            <button
              type="button"
              className="secondary-button"
              onClick={() =>
                setEditing({
                  ...editing,
                  sections: [...editing.sections, { title: '', format: 'bullets', description: '' }]
                })
              }
            >
              Add Section
            </button>
            <span className="spacer" />
            <button type="button" className="ghost-button" onClick={() => setEditing(null)}>
              Cancel
            </button>
            <button type="button" onClick={handleSave}>
              Save Template
            </button>
          </div>
        </div>
      )}
      <div role="alert">{saveError && <p className="error">{saveError}</p>}</div>
    </section>
  )
}
