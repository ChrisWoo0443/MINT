import { useEffect, useRef, useState } from 'react'
import type { AskChat, AskSource } from '../../../shared/api-types'
import { getAiConfig } from '../lib/ai-config'
import {
  isPendingVisible,
  shouldAdoptCompletedChat,
  shouldClearInput,
  type PendingAsk
} from '../lib/ask-state'

const SUGGESTED_QUESTIONS = [
  'What did we decide this week?',
  'List my open action items',
  'Summarize my last meeting'
]

interface AskPageProps {
  initialChatId: string | null
  onOpenMeeting: (meetingId: string) => void
  onActiveChatChange?: (chatId: string | null) => void
}

export function AskSourceButtons({
  sources,
  onOpenMeeting
}: {
  sources: AskSource[]
  onOpenMeeting: (meetingId: string) => void
}): React.JSX.Element | null {
  if (sources.length === 0) return null
  return (
    <div className="ask-sources">
      <span className="ask-sources-label">Sources</span>
      {sources.map((source) => (
        <button
          key={source.meetingId}
          type="button"
          className="ask-source-button"
          onClick={() => onOpenMeeting(source.meetingId)}
        >
          {source.title}
        </button>
      ))}
    </div>
  )
}

export function AskPage({
  initialChatId,
  onOpenMeeting,
  onActiveChatChange
}: AskPageProps): React.JSX.Element {
  const [chats, setChats] = useState<AskChat[]>([])
  const [activeChatId, setActiveChatId] = useState<string | null>(initialChatId)
  const [question, setQuestion] = useState('')
  const [pending, setPending] = useState<PendingAsk | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const conversationEndRef = useRef<HTMLDivElement>(null)
  const activeChat = chats.find((chat) => chat.id === activeChatId) ?? null
  const isSending = pending !== null
  const showPending = isPendingVisible(pending, activeChatId)
  const activeChatIdRef = useRef(activeChatId)
  const questionRef = useRef(question)

  useEffect(() => {
    activeChatIdRef.current = activeChatId
    onActiveChatChange?.(activeChatId)
  }, [activeChatId, onActiveChatChange])

  useEffect(() => {
    questionRef.current = question
  }, [question])

  useEffect(() => {
    window.mintAPI.ask
      .listChats()
      .then(setChats)
      .catch(() => setErrorMessage('Unable to load your chats.'))
  }, [])

  useEffect(() => {
    conversationEndRef.current?.scrollIntoView?.({ block: 'end' })
  }, [activeChat?.messages.length, showPending])

  const sendQuestion = async (): Promise<void> => {
    const trimmedQuestion = question.trim()
    if (!trimmedQuestion || isSending) return
    const sendingChatId = activeChatId
    setErrorMessage(null)
    setPending({ chatId: sendingChatId, question: trimmedQuestion })
    try {
      const updatedChat = await window.mintAPI.ask.send({
        chatId: sendingChatId ?? undefined,
        question: trimmedQuestion,
        ai: getAiConfig()
      })
      setChats((previous) => [updatedChat, ...previous.filter((chat) => chat.id !== updatedChat.id)])
      const stillThere = activeChatIdRef.current
      if (shouldClearInput(sendingChatId, stillThere, trimmedQuestion, questionRef.current)) {
        setQuestion('')
      }
      if (shouldAdoptCompletedChat(sendingChatId, stillThere)) setActiveChatId(updatedChat.id)
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to get an answer. Try again.')
    } finally {
      setPending(null)
    }
  }

  const deleteChat = async (chat: AskChat): Promise<void> => {
    const confirmed = await window.mintAPI.confirm({
      message: `Delete “${chat.title}”?`,
      detail: 'This conversation will be permanently deleted.',
      confirmLabel: 'Delete Chat'
    })
    if (!confirmed) return
    try {
      await window.mintAPI.ask.deleteChat(chat.id)
      setChats((previous) => previous.filter((existing) => existing.id !== chat.id))
      if (activeChatIdRef.current === chat.id) setActiveChatId(null)
    } catch {
      setErrorMessage('Unable to delete the chat. Try again.')
    }
  }

  return (
    <div className="ask-page">
      <aside className="ask-chat-list" aria-label="Chats">
        <button
          type="button"
          className="ask-new-chat"
          onClick={() => {
            setActiveChatId(null)
            setErrorMessage(null)
          }}
        >
          New chat
        </button>
        {chats.length > 0 && <p className="ask-chat-list-heading">Recent</p>}
        <ul>
          {chats.map((chat) => (
            <li key={chat.id} className={chat.id === activeChatId ? 'active' : ''}>
              <button
                type="button"
                className="ask-chat-title"
                aria-current={chat.id === activeChatId ? 'true' : undefined}
                onClick={() => setActiveChatId(chat.id)}
              >
                {chat.title}
              </button>
              <button
                type="button"
                className="ask-chat-delete"
                aria-label={`Delete chat ${chat.title}`}
                onClick={() => deleteChat(chat)}
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      </aside>
      <section className="ask-conversation" aria-label="Conversation">
        <div className="ask-messages">
          {!activeChat && !showPending && (
            <div className="ask-empty">
              <span className="ask-empty-mark" aria-hidden="true" />
              <h2 className="ask-empty-title">Ask your meetings</h2>
              <p>Answers come from your transcripts and notes, with links to the source.</p>
              <div className="ask-suggestions">
                {SUGGESTED_QUESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    className="ask-suggestion"
                    onClick={() => setQuestion(suggestion)}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          )}
          {activeChat?.messages.map((message, index) => (
            <div key={index} className={`ask-message ask-message-${message.role}`}>
              <p className="ask-message-text">{message.content}</p>
              {message.role === 'assistant' && message.sources && (
                <AskSourceButtons sources={message.sources} onOpenMeeting={onOpenMeeting} />
              )}
            </div>
          ))}
          {showPending && pending && (
            <div className="ask-message ask-message-user">
              <p className="ask-message-text">{pending.question}</p>
            </div>
          )}
          <div role="status" className="ask-status">
            {showPending && <span className="thinking">Thinking</span>}
          </div>
          <div role="alert">{errorMessage && <p className="error">{errorMessage}</p>}</div>
          <div ref={conversationEndRef} />
        </div>
        <form
          className="ask-form"
          onSubmit={(event) => {
            event.preventDefault()
            sendQuestion()
          }}
        >
          <textarea
            aria-label="Your question"
            placeholder="Ask across your meetings…"
            rows={2}
            maxLength={4000}
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault()
                sendQuestion()
              }
            }}
          />
          <button
            type="submit"
            className="ask-send"
            disabled={isSending || question.trim().length === 0}
          >
            Ask
          </button>
        </form>
      </section>
    </div>
  )
}
