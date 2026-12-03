import type { ConversationResponse } from '../types/chat';

export function orderConversationsByActivity(
  conversations: ConversationResponse[]
): ConversationResponse[] {
  return [...conversations].sort((left, right) => {
    const timeDifference =
      new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime();
    return timeDifference || right.conversationId - left.conversationId;
  });
}

export function applyMessageActivity(
  conversations: ConversationResponse[],
  conversationId: number,
  messageId: number,
  content: string,
  createdAt: string,
  options?: { incrementUnread?: boolean }
): { list: ConversationResponse[]; found: boolean } {
  const index = conversations.findIndex((c) => c.conversationId === conversationId);
  if (index < 0) {
    return { list: conversations, found: false };
  }

  const conversation = conversations[index];
  const currentTime = new Date(conversation.updatedAt).getTime();
  const incomingTime = new Date(createdAt).getTime();
  const isNewer =
    incomingTime > currentTime ||
    (incomingTime === currentTime && messageId > (conversation.lastMessageId ?? 0));

  if (!isNewer) {
    return { list: conversations, found: true };
  }

  const nextUnread = options?.incrementUnread
    ? (conversation.unreadCount ?? 0) + 1
    : conversation.unreadCount;

  const updated = conversations.slice();
  updated[index] = {
    ...conversation,
    lastMessage: content,
    updatedAt: createdAt,
    lastMessageId: messageId,
    ...(nextUnread !== undefined ? { unreadCount: nextUnread } : {}),
  };
  return { list: orderConversationsByActivity(updated), found: true };
}

export function applyMessageEdited(
  conversations: ConversationResponse[],
  conversationId: number,
  messageId: number,
  content: string
): ConversationResponse[] {
  return conversations.map((c) =>
    c.conversationId === conversationId && c.lastMessageId === messageId
      ? { ...c, lastMessage: content }
      : c
  );
}

export function isLatestMessage(
  conversations: ConversationResponse[],
  conversationId: number,
  messageId: number
): boolean {
  const conv = conversations.find((c) => c.conversationId === conversationId);
  return Boolean(conv && conv.lastMessageId === messageId);
}

export function upsertConversation(
  conversations: ConversationResponse[],
  conversation: ConversationResponse
): ConversationResponse[] {
  const exists = conversations.some((c) => c.conversationId === conversation.conversationId);
  const next = exists
    ? conversations.map((c) =>
        c.conversationId === conversation.conversationId ? conversation : c
      )
    : [conversation, ...conversations];
  return orderConversationsByActivity(next);
}

export function removeConversationById(
  conversations: ConversationResponse[],
  conversationId: number
): ConversationResponse[] {
  return conversations.filter((c) => c.conversationId !== conversationId);
}

export function clearConversationUnread(
  conversations: ConversationResponse[],
  conversationId: number,
  lastReadMessageId?: number | null
): ConversationResponse[] {
  return conversations.map((c) => {
    if (c.conversationId !== conversationId) return c;
    const nextReadId =
      lastReadMessageId !== undefined
        ? lastReadMessageId
        : (c.lastReadMessageId ?? c.lastMessageId ?? null);
    if ((c.unreadCount ?? 0) === 0 && c.lastReadMessageId === nextReadId) {
      return c;
    }
    return {
      ...c,
      unreadCount: 0,
      lastReadMessageId: nextReadId,
    };
  });
}

export function applyConversationRead(
  conversations: ConversationResponse[],
  conversationId: number,
  readerUsername: string,
  currentUsername: string,
  lastReadMessageId: number | null
): ConversationResponse[] {
  return conversations.map((c) => {
    if (c.conversationId !== conversationId) return c;
    if (readerUsername === currentUsername) {
      return {
        ...c,
        unreadCount: 0,
        lastReadMessageId:
          lastReadMessageId !== null
            ? Math.max(c.lastReadMessageId ?? 0, lastReadMessageId)
            : c.lastReadMessageId ?? null,
      };
    }
    if (lastReadMessageId === null) return c;
    const nextPeerReadId = Math.max(c.peerLastReadMessageId ?? 0, lastReadMessageId);
    if (c.peerLastReadMessageId === nextPeerReadId) return c;
    return {
      ...c,
      peerLastReadMessageId: nextPeerReadId,
    };
  });
}

export function applyConversationRenamed(
  conversations: ConversationResponse[],
  conversationId: number,
  name: string
): ConversationResponse[] {
  return conversations.map((c) =>
    c.conversationId === conversationId ? { ...c, name } : c
  );
}
