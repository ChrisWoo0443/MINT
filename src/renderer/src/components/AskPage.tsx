import { useEffect, useRef, useState } from 'react'
import type { AskChat, AskSource } from '../../../shared/api-types'
import { getAiConfig } from '../lib/ai-config'

interface AskPageProps {
  initialChatId: string | null
  onOpenMeeting: (meetingId: string) => void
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

export function AskPage({ initialChatId, onOpenMeeting }: AskPageProps): React.JSX.Element {
  const [chats, setChats] = useState<AskChat[]>([])
  const [activeChatId, setActiveChatId] = useState<string | null>(initialChatId)
  const [question, setQuestion] = useState('')
  const [pendingQuestion, setPendingQuestion] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const conversationEndRef = useRef<HTMLDivElement>(null)
  const activeChat = chats.find((chat) => chat.id === activeChatId) ?? null
  const isSending = pendingQuestion !== null

  useEffect(() => {
    window.mintAPI.ask
      .listChats()
      .then(setChats)
      .catch(() => setErrorMessage('Unable to load your chats.'))
  }, [])

  useEffect(() => {
    conversationEndRef.current?.scrollIntoView?.({ block: 'end' })
  }, [activeChat?.messages.length, isSending])

  const sendQuestion = async (): Promise<void> => {
    const trimmedQuestion = question.trim()
    if (!trimmedQuestion || isSending) return
    setErrorMessage(null)
    setPendingQuestion(trimmedQuestion)
    try {
      const updatedChat = await window.mintAPI.ask.send({
        chatId: activeChatId ?? undefined,
        question: trimmedQuestion,
        ai: getAiConfig()
      })
      setChats((previous) => [updatedChat, ...previous.filter((chat) => chat.id !== updatedChat.id)])
      setActiveChatId(updatedChat.id)
      setQuestion('')
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to get an answer. Try again.')
    } finally {
      setPendingQuestion(null)
    }
  }

  const deleteChat = async (chat: AskChat): Promise<void> => {
    const confirmed = await window.mintAPI.confirm({
      message: `Delete “${chat.title}”?`,
      detail: 'This conversation will be permanently deleted.',
      confirmLabel: 'Delete Chat'
    })
    if (!confirmed) return
    await window.mintAPI.ask.deleteChat(chat.id)
    setChats((previous) => previous.filter((existing) => existing.id !== chat.id))
    if (activeChatId === chat.id) setActiveChatId(null)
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
          {!activeChat && !isSending && (
            <p className="ask-empty">Ask a question about your meetings.</p>
          )}
          {activeChat?.messages.map((message, index) => (
            <div key={index} className={`ask-message ask-message-${message.role}`}>
              <p className="ask-message-text">{message.content}</p>
              {message.role === 'assistant' && message.sources && (
                <AskSourceButtons sources={message.sources} onOpenMeeting={onOpenMeeting} />
              )}
            </div>
          ))}
          {pendingQuestion && (
            <div className="ask-message ask-message-user">
              <p className="ask-message-text">{pendingQuestion}</p>
            </div>
          )}
          <div role="status" className="ask-status">
            {isSending && 'Thinking…'}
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
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault()
                sendQuestion()
              }
            }}
          />
          <button type="submit" disabled={isSending || question.trim().length === 0}>
            Ask
          </button>
        </form>
      </section>
    </div>
  )
}
