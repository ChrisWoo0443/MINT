import { AskAnswer } from './AskAnswer'
import type { AskChat } from '../../../shared/api-types'

interface QuickAnswerPaneProps {
  chat: AskChat
  onOpenMeeting: (meetingId: string) => void
  onContinueInAsk: (chatId: string) => void
  onDismiss: () => void
}

export function QuickAnswerPane({
  chat,
  onOpenMeeting,
  onContinueInAsk,
  onDismiss
}: QuickAnswerPaneProps): React.JSX.Element {
  const answer = chat.messages[chat.messages.length - 1]

  return (
    <section className="quick-answer-pane page" aria-labelledby="quick-answer-heading">
      <div className="detail-toolbar">
        <button type="button" className="secondary-button" onClick={onDismiss}>
          Close
        </button>
      </div>
      <h2 id="quick-answer-heading" className="quick-ask-eyebrow">
        Answer
      </h2>
      <AskAnswer
        content={answer?.content ?? ''}
        sources={answer?.sources ?? []}
        onOpenMeeting={onOpenMeeting}
      />
      <div className="quick-ask-footer">
        <button type="button" className="secondary-button" onClick={() => onContinueInAsk(chat.id)}>
          Continue in Ask
        </button>
      </div>
    </section>
  )
}
