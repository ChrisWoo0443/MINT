import type { ReactNode } from 'react'
import type { AskSource } from '../../../shared/api-types'
import { citationNumbers, parseAnswer } from '../lib/ask-answer'

interface AskAnswerProps {
  content: string
  sources: AskSource[]
  onOpenMeeting: (meetingId: string) => void
}

function shortDate(dateStr: string): string {
  const date = new Date(dateStr)
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(date.getFullYear() !== new Date().getFullYear() && { year: 'numeric' })
  })
}

export function AskAnswer({ content, sources, onOpenMeeting }: AskAnswerProps): React.JSX.Element {
  const numbers = citationNumbers(content, sources)

  const inline = (text: string): ReactNode[] =>
    text.split(/(\*\*[^*]+\*\*|\[\d+\])/).map((part, index) => {
      const bold = part.match(/^\*\*([^*]+)\*\*$/)
      if (bold) return <strong key={index}>{bold[1]}</strong>
      const cite = part.match(/^\[(\d+)\]$/)
      const number = cite ? numbers.get(Number(cite[1])) : undefined
      const source = number === undefined ? undefined : sources[number - 1]
      if (!number || !source) return part
      return (
        <button
          key={index}
          type="button"
          className="ask-cite"
          aria-label={`Source ${number}: ${source.title}`}
          title={source.title}
          onClick={() => onOpenMeeting(source.meetingId)}
        >
          {number}
        </button>
      )
    })

  const list = (ordered: boolean, items: string[]): React.JSX.Element => {
    const ListTag = ordered ? 'ol' : 'ul'
    return (
      <ListTag className="ask-answer-list">
        {items.map((item, index) => (
          <li key={index}>{inline(item)}</li>
        ))}
      </ListTag>
    )
  }

  return (
    <div className="ask-answer">
      {parseAnswer(content).map((block, index) => {
        switch (block.kind) {
          case 'heading':
            return (
              <h3 key={index} className="ask-answer-heading">
                {inline(block.text)}
              </h3>
            )
          case 'paragraph':
            return <p key={index}>{inline(block.text)}</p>
          case 'list':
            return <div key={index}>{list(block.ordered, block.items)}</div>
          case 'card':
            return (
              <section key={index} className="ask-card">
                <h3 className="ask-card-title">{inline(block.title)}</h3>
                {list(block.ordered, block.items)}
              </section>
            )
        }
      })}
      {sources.length > 0 && (
        <div className="ask-sources">
          <h3 className="ask-sources-label">Sources</h3>
          <ul>
            {sources.map((source, index) => (
              <li key={source.meetingId}>
                <button
                  type="button"
                  className="ask-source"
                  onClick={() => onOpenMeeting(source.meetingId)}
                >
                  {numbers.size > 0 && (
                    <span className="ask-cite" aria-hidden="true">
                      {index + 1}
                    </span>
                  )}
                  <span className="ask-source-title">{source.title}</span>
                  <span className="ask-source-date">{shortDate(source.startedAt)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
