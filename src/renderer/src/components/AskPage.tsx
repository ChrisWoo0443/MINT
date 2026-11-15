import { useEffect, useRef, useState } from 'react'
import type { AskChat, MenuPosition } from '../../../shared/api-types'
import { getAiConfig } from '../lib/ai-config'
import { dateGroupOf, meetingWhen } from '../lib/meeting-groups'
import { AskAnswer } from './AskAnswer'
import { AskModelPicker } from './AskModelPicker'
import {
  isPendingVisible,
  shouldAdoptCompletedChat,
  shouldRestoreInput,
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
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null)
  const [renamingChatId, setRenamingChatId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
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
    setQuestion('')
    try {
      const updatedChat = await window.mintAPI.ask.send({
        chatId: sendingChatId ?? undefined,
        question: trimmedQuestion,
        ai: getAiConfig()
      })
      setChats((previous) => [updatedChat, ...previous.filter((chat) => chat.id !== updatedChat.id)])
      if (shouldAdoptCompletedChat(sendingChatId, activeChatIdRef.current)) {
        setActiveChatId(updatedChat.id)
      }
    } catch (error) {
      if (shouldRestoreInput(sendingChatId, activeChatIdRef.current, questionRef.current)) {
        setQuestion(trimmedQuestion)
      }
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

  const openChatMenu = async (chat: AskChat, position?: MenuPosition): Promise<void> => {
    const action = await window.mintAPI.menus.showChatMenu(position ? { position } : {})
    if (action === 'rename') startRename(chat)
    if (action === 'delete') await deleteChat(chat)
  }

  const startRename = (chat: AskChat): void => {
    setRenameValue(chat.title)
    setRenamingChatId(chat.id)
  }

  const commitRename = (chat: AskChat): void => {
    // Escape unmounts the field; ignore the blur that can follow.
    if (renamingChatId !== chat.id) return
    setRenamingChatId(null)
    const title = renameValue.trim()
    if (!title || title === chat.title) return
    const withTitle = (newTitle: string) => (previous: AskChat[]) =>
      previous.map((existing) =>
        existing.id === chat.id ? { ...existing, title: newTitle } : existing
      )
    setChats(withTitle(title))
    window.mintAPI.ask.renameChat(chat.id, title).catch(() => {
      setChats(withTitle(chat.title))
      setErrorMessage('Unable to rename the chat. Try again.')
    })
  }

  const copyAnswer = (content: string, index: number): void => {
    navigator.clipboard
      .writeText(content)
      .then(() => {
        setCopiedIndex(index)
        window.setTimeout(() => setCopiedIndex(null), 1500)
      })
      .catch(() => setErrorMessage('Unable to copy the answer.'))
  }

  const chatGroups: { key: string; label: string; chats: AskChat[] }[] = []
  const newestFirst = [...chats].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  )
  for (const chat of newestFirst) {
    const group = dateGroupOf(chat.createdAt)
    const last = chatGroups[chatGroups.length - 1]
    if (last?.key === group.key) last.chats.push(chat)
    else chatGroups.push({ ...group, chats: [chat] })
  }

  return (
    <div className="ask-page">
      <aside className="ask-chat-list" aria-label="Chats">
        <div className="ask-chat-list-header">
          <h2 className="ask-chat-list-heading">Chats</h2>
          <button
            type="button"
            className="ask-new-chat"
            aria-label="New chat"
            title="New chat"
            onClick={() => {
              setActiveChatId(null)
              setErrorMessage(null)
            }}
          >
            +
          </button>
        </div>
        {chatGroups.map((group) => (
          <section key={group.key} className="ask-chat-group">
            <h3 className="ask-chat-group-heading">{group.label}</h3>
            <ul>
              {group.chats.map((chat) => (
                <li
                  key={chat.id}
                  className={chat.id === activeChatId ? 'active' : ''}
                  onContextMenu={(event) => {
                    if (renamingChatId === chat.id) return
                    event.preventDefault()
                    void openChatMenu(chat)
                  }}
                >
                  {renamingChatId === chat.id ? (
                    <input
                      className="ask-chat-rename-input"
                      aria-label="Chat name"
                      autoFocus
                      maxLength={200}
                      value={renameValue}
                      onFocus={(event) => event.currentTarget.select()}
                      onChange={(event) => setRenameValue(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') commitRename(chat)
                        if (event.key === 'Escape') setRenamingChatId(null)
                      }}
                      onBlur={() => commitRename(chat)}
                    />
                  ) : (
                    <>
                      <button
                        type="button"
                        className="ask-chat-title"
                        aria-current={chat.id === activeChatId ? 'true' : undefined}
                        onClick={() => setActiveChatId(chat.id)}
                        onDoubleClick={() => startRename(chat)}
                      >
                        <span className="ask-chat-title-text">{chat.title}</span>
                        <span className="ask-chat-when">
                          {meetingWhen(chat.createdAt, group.key)}
                        </span>
                      </button>
                      <button
                        type="button"
                        className="ask-chat-options"
                        aria-label={`Chat options: ${chat.title}`}
                        aria-haspopup="menu"
                        title="More options"
                        onClick={(event) => {
                          const rect = event.currentTarget.getBoundingClientRect()
                          void openChatMenu(chat, {
                            x: Math.round(rect.left),
                            y: Math.round(rect.bottom + 4)
                          })
                        }}
                      >
                        ⋯
                      </button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </aside>
      <section className="ask-conversation" aria-label="Conversation">
        <div className="ask-messages">
          {!activeChat && !showPending && (
            <div className="ask-empty">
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
          {activeChat?.messages.map((message, index) =>
            message.role === 'user' ? (
              <div key={index} className="ask-message ask-message-user">
                <p className="ask-message-text">{message.content}</p>
              </div>
            ) : (
              <div key={index} className="ask-message ask-message-assistant">
                <AskAnswer
                  content={message.content}
                  sources={message.sources ?? []}
                  onOpenMeeting={onOpenMeeting}
                />
                <div className="ask-message-actions">
                  <button
                    type="button"
                    className="ask-copy"
                    onClick={() => copyAnswer(message.content, index)}
                  >
                    {copiedIndex === index ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>
            )
          )}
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
        <div className="ask-composer-dock">
          <form
            className="ask-composer"
            onSubmit={(event) => {
              event.preventDefault()
              sendQuestion()
            }}
          >
            <textarea
              aria-label="Your question"
              placeholder={activeChat ? 'Ask a follow-up…' : 'Ask across your meetings…'}
              rows={1}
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
            <div className="ask-composer-footer">
              <span className="ask-composer-hint">↵ to send · ⇧↵ for a new line</span>
              <button
                type="submit"
                className="ask-send"
                aria-label="Ask"
                title="Ask (↵)"
                disabled={isSending || question.trim().length === 0}
              />
            </div>
          </form>
          <div className="ask-composer-meta">
            <AskModelPicker />
          </div>
        </div>
      </section>
    </div>
  )
}
