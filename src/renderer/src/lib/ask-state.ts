export interface PendingAsk {
  chatId: string | null
  question: string
}

// Only follow a finished answer if the user is still where the send started.
export function shouldAdoptCompletedChat(
  sendingChatId: string | null,
  activeChatId: string | null
): boolean {
  return sendingChatId === activeChatId
}

// The box clears on send; a failed question comes back only if nothing replaced it.
export function shouldRestoreInput(
  sendingChatId: string | null,
  activeChatId: string | null,
  currentQuestion: string
): boolean {
  return shouldAdoptCompletedChat(sendingChatId, activeChatId) && currentQuestion.trim() === ''
}

export function isPendingVisible(pending: PendingAsk | null, activeChatId: string | null): boolean {
  return pending !== null && pending.chatId === activeChatId
}

export function isCurrentQuery(askedQuery: string, currentQuery: string): boolean {
  return askedQuery === currentQuery.trim()
}
