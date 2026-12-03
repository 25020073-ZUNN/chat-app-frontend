import { useCallback, useEffect, useRef, useState } from 'react';
import {
  deleteMessage as deleteMessageApi,
  editMessage as editMessageApi,
  getConversationMessages,
  sendMessage as sendMessageApi,
  toggleMessageReaction as toggleMessageReactionApi,
} from '../api/chat';
import { wsManager } from '../api/websocket';
import type { AuthUser } from '../types/auth';
import type { MessageResponse, ReactionSummary, WsChatMessageEvent } from '../types/chat';
import { getErrorMessage } from '../utils/format';

const PAGE_SIZE = 50;
const TYPING_TIMEOUT_MS = 4000;

function computeOptimisticReactions(
  existing: ReactionSummary[] | undefined,
  username: string,
  emoji: string
): ReactionSummary[] {
  const list = existing ?? [];
  const hadSameEmoji = list.some((r) => r.emoji === emoji && r.usernames.includes(username));

  // Remove user's previous reaction from any emoji
  const cleaned: ReactionSummary[] = [];
  for (const r of list) {
    const nextUsers = r.usernames.filter((u) => u !== username);
    if (nextUsers.length > 0) {
      cleaned.push({ emoji: r.emoji, count: nextUsers.length, usernames: nextUsers });
    }
  }

  if (hadSameEmoji) {
    return cleaned;
  }

  const target = cleaned.find((r) => r.emoji === emoji);
  if (target) {
    return cleaned.map((r) =>
      r.emoji === emoji
        ? { ...r, count: r.usernames.length + 1, usernames: [...r.usernames, username] }
        : r
    );
  }
  return [...cleaned, { emoji, count: 1, usernames: [username] }];
}

interface TypingState {
  conversationId: number | null;
  users: string[];
}

interface MessagesState {
  conversationId: number | null;
  items: MessageResponse[];
  hasMore: boolean;
  error: string | null;
  sendError: string | null;
  loaded: boolean;
}

const EMPTY_STATE: MessagesState = {
  conversationId: null,
  items: [],
  hasMore: false,
  error: null,
  sendError: null,
  loaded: false,
};

interface UseMessagesOptions {
  currentUser: AuthUser | null;
  activeConversationId: number | null;
  activeConversationIdRef: React.RefObject<number | null>;
  messagesContainerRef: React.RefObject<HTMLElement | null>;
  isNearBottomRef: React.RefObject<boolean>;
  scrollToBottom: (smooth?: boolean) => void;
  onMessageActivity: (
    conversationId: number,
    messageId: number,
    content: string,
    createdAt: string
  ) => void;
  onMessageEdited: (conversationId: number, messageId: number, content: string) => void;
  onMessageDeleted: (conversationId: number, messageId: number) => void;
  onMembersAddedEvent: (conversationId: number) => void;
  onConversationDeletedEvent: (conversationId: number) => void;
  onConversationReadEvent?: (
    conversationId: number,
    readerUsername: string,
    lastReadMessageId: number | null
  ) => void;
  onConversationUpdatedEvent?: (conversationId: number, name: string) => void;
  onMemberRemovedEvent?: (conversationId: number, removedUsername: string) => void;
  onIncomingActiveMessage?: (
    conversationId: number,
    messageId: number,
    senderUsername: string
  ) => void;
}

export function useMessages({
  currentUser,
  activeConversationId,
  activeConversationIdRef,
  messagesContainerRef,
  isNearBottomRef,
  scrollToBottom,
  onMessageActivity,
  onMessageEdited,
  onMessageDeleted,
  onMembersAddedEvent,
  onConversationDeletedEvent,
  onConversationReadEvent,
  onConversationUpdatedEvent,
  onMemberRemovedEvent,
  onIncomingActiveMessage,
}: UseMessagesOptions) {
  const [state, setState] = useState<MessagesState>(EMPTY_STATE);
  const [typingState, setTypingState] = useState<TypingState>({ conversationId: null, users: [] });
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [sending, setSending] = useState(false);

  const pageRef = useRef(0);
  const loadVersionRef = useRef(0);
  const typingTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const callbacksRef = useRef({
    scrollToBottom,
    onMessageActivity,
    onMessageEdited,
    onMessageDeleted,
    onMembersAddedEvent,
    onConversationDeletedEvent,
    onConversationReadEvent,
    onConversationUpdatedEvent,
    onMemberRemovedEvent,
    onIncomingActiveMessage,
  });

  useEffect(() => {
    callbacksRef.current = {
      scrollToBottom,
      onMessageActivity,
      onMessageEdited,
      onMessageDeleted,
      onMembersAddedEvent,
      onConversationDeletedEvent,
      onConversationReadEvent,
      onConversationUpdatedEvent,
      onMemberRemovedEvent,
      onIncomingActiveMessage,
    };
  }, [
    scrollToBottom,
    onMessageActivity,
    onMessageEdited,
    onMessageDeleted,
    onMembersAddedEvent,
    onConversationDeletedEvent,
    onConversationReadEvent,
    onConversationUpdatedEvent,
    onMemberRemovedEvent,
    onIncomingActiveMessage,
  ]);

  const setSendError = useCallback(
    (message: string | null) => {
      setState((prev) => ({
        ...(prev.conversationId === activeConversationId
          ? prev
          : { ...EMPTY_STATE, conversationId: activeConversationId, loaded: true }),
        sendError: message,
      }));
    },
    [activeConversationId]
  );

  const fetchInitialMessages = useCallback(
    async (convId: number, options?: { silent?: boolean }) => {
      const requestVersion = ++loadVersionRef.current;

      try {
        const resultPage = await getConversationMessages(convId, 0, PAGE_SIZE);
        if (
          requestVersion !== loadVersionRef.current ||
          activeConversationIdRef.current !== convId
        ) {
          return;
        }

        const chronological = resultPage.content.slice().reverse();

        if (!options?.silent) {
          pageRef.current = resultPage.number;
          setState({
            conversationId: convId,
            items: chronological,
            hasMore: !resultPage.last,
            error: null,
            sendError: null,
            loaded: true,
          });
          setLoadingOlder(false);
          requestAnimationFrame(() => {
            callbacksRef.current.scrollToBottom(false);
            isNearBottomRef.current = true;
          });
        } else {
          // On silent reconnect resync, merge any older loaded messages with latest page
          setState((prev) => {
            if (prev.conversationId !== convId) return prev;
            const latestIds = new Set(chronological.map((m) => m.id));
            const olderPreserved = prev.items.filter(
              (m) => m.conversationId === convId && !latestIds.has(m.id)
            );
            const merged = [...olderPreserved, ...chronological];
            merged.sort(
              (a, b) =>
                new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime() || a.id - b.id
            );
            return { ...prev, items: merged, loaded: true };
          });
        }
      } catch (err: unknown) {
        if (
          requestVersion !== loadVersionRef.current ||
          activeConversationIdRef.current !== convId
        ) {
          return;
        }
        if (!options?.silent) {
          setState({
            conversationId: convId,
            items: [],
            hasMore: false,
            error: getErrorMessage(err, 'Không thể tải lịch sử tin nhắn'),
            sendError: null,
            loaded: true,
          });
        }
      }
    },
    [activeConversationIdRef, isNearBottomRef]
  );

  // Load messages when activeConversationId changes (stale messages automatically hidden by conversationId scope)
  useEffect(() => {
    loadVersionRef.current += 1;
    pageRef.current = 0;

    if (!currentUser || activeConversationId === null) {
      return;
    }

    const requestVersion = ++loadVersionRef.current;
    const convId = activeConversationId;
    let cancelled = false;

    void (async () => {
      try {
        const resultPage = await getConversationMessages(convId, 0, PAGE_SIZE);
        if (
          cancelled ||
          requestVersion !== loadVersionRef.current ||
          activeConversationIdRef.current !== convId
        ) {
          return;
        }

        const chronological = resultPage.content.slice().reverse();
        pageRef.current = resultPage.number;
        setState({
          conversationId: convId,
          items: chronological,
          hasMore: !resultPage.last,
          error: null,
          sendError: null,
          loaded: true,
        });
        setLoadingOlder(false);
        requestAnimationFrame(() => {
          callbacksRef.current.scrollToBottom(false);
          isNearBottomRef.current = true;
        });
      } catch (err: unknown) {
        if (
          cancelled ||
          requestVersion !== loadVersionRef.current ||
          activeConversationIdRef.current !== convId
        ) {
          return;
        }
        setState({
          conversationId: convId,
          items: [],
          hasMore: false,
          error: getErrorMessage(err, 'Không thể tải lịch sử tin nhắn'),
          sendError: null,
          loaded: true,
        });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [currentUser, activeConversationId, activeConversationIdRef, isNearBottomRef]);

  // Subscribe to active conversation STOMP topic + reconnect resync
  useEffect(() => {
    if (!currentUser || activeConversationId === null) {
      return;
    }

    const unsubscribeTopic = wsManager.subscribeToConversation(
      activeConversationId,
      (event: WsChatMessageEvent) => {
        if (event.type === 'MESSAGE_CREATED') {
          if (activeConversationIdRef.current === event.conversationId && event.id != null) {
            const newMsg: MessageResponse = {
              id: event.id,
              conversationId: event.conversationId,
              senderUsername: event.sender || '',
              senderAvatarUrl: event.senderAvatarUrl ?? null,
              content: event.content || '',
              createdAt: event.createdAt || new Date().toISOString(),
              editedAt: event.editedAt || null,
              attachments: event.attachments ?? [],
              reactions: event.reactions ?? [],
            };

            setState((prev) => {
              if (activeConversationIdRef.current !== event.conversationId) return prev;
              const baseItems = prev.conversationId === event.conversationId ? prev.items : [];
              if (baseItems.some((m) => m.id === newMsg.id)) return prev;
              return {
                ...prev,
                conversationId: event.conversationId,
                items: [...baseItems, newMsg],
              };
            });

            const isMine = event.sender === currentUser.username;
            if (event.sender) {
              const existingTimer = typingTimersRef.current.get(event.sender);
              if (existingTimer) {
                clearTimeout(existingTimer);
                typingTimersRef.current.delete(event.sender);
              }
              setTypingState((prev) =>
                prev.conversationId === event.conversationId && prev.users.includes(event.sender!)
                  ? { ...prev, users: prev.users.filter((u) => u !== event.sender) }
                  : prev
              );
            }
            if (isMine) {
              requestAnimationFrame(() => {
                callbacksRef.current.scrollToBottom(true);
                isNearBottomRef.current = true;
              });
            } else if (isNearBottomRef.current) {
              requestAnimationFrame(() => {
                callbacksRef.current.scrollToBottom(true);
              });
            }
            callbacksRef.current.onIncomingActiveMessage?.(
              event.conversationId,
              event.id,
              event.sender || ''
            );
          }

          if (event.id != null && event.createdAt) {
            const hasFile = event.attachments?.some((a) => a.kind === 'FILE');
            const previewText =
              event.content?.trim() ||
              (hasFile
                ? '[Tệp đính kèm]'
                : event.attachments && event.attachments.length > 0
                  ? '[Hình ảnh]'
                  : '');
            callbacksRef.current.onMessageActivity(
              event.conversationId,
              event.id,
              previewText,
              event.createdAt
            );
          }
          return;
        }

        if (event.type === 'TYPING') {
          const sender = event.sender;
          if (!sender || sender === currentUser.username) return;
          if (event.conversationId !== activeConversationId) return;

          const isTyping =
            event.content === 'true' ||
            (event.content != null &&
              event.content !== 'false' &&
              event.content !== '0' &&
              event.content !== 'stopped');

          const existingTimer = typingTimersRef.current.get(sender);
          if (existingTimer) {
            clearTimeout(existingTimer);
            typingTimersRef.current.delete(sender);
          }

          if (isTyping) {
            setTypingState((prev) => {
              const baseUsers = prev.conversationId === activeConversationId ? prev.users : [];
              if (baseUsers.includes(sender)) return prev;
              return { conversationId: activeConversationId, users: [...baseUsers, sender] };
            });
            const timer = setTimeout(() => {
              typingTimersRef.current.delete(sender);
              setTypingState((prev) =>
                prev.conversationId === activeConversationId
                  ? { ...prev, users: prev.users.filter((u) => u !== sender) }
                  : prev
              );
            }, TYPING_TIMEOUT_MS);
            typingTimersRef.current.set(sender, timer);
          } else {
            setTypingState((prev) =>
              prev.conversationId === activeConversationId
                ? { ...prev, users: prev.users.filter((u) => u !== sender) }
                : prev
            );
          }
          return;
        }

        if (event.type === 'CONVERSATION_READ') {
          if (event.sender) {
            callbacksRef.current.onConversationReadEvent?.(
              event.conversationId,
              event.sender,
              event.id ?? null
            );
          }
          return;
        }

        if (event.type === 'CONVERSATION_UPDATED') {
          if (event.content) {
            callbacksRef.current.onConversationUpdatedEvent?.(event.conversationId, event.content);
          }
          return;
        }

        if (event.type === 'CONVERSATION_MEMBER_REMOVED') {
          if (event.conversationId === activeConversationId) {
            callbacksRef.current.onMemberRemovedEvent?.(event.conversationId, event.content || '');
          }
          return;
        }

        if (event.type === 'MESSAGE_UPDATED') {
          if (event.id == null) return;
          setState((prev) => {
            if (prev.conversationId !== event.conversationId) return prev;
            return {
              ...prev,
              items: prev.items.map((m) =>
                m.id === event.id
                  ? {
                      ...m,
                      content: event.content ?? m.content,
                      editedAt: event.editedAt ?? m.editedAt,
                      attachments: event.attachments ?? m.attachments,
                      reactions: event.reactions ?? m.reactions,
                    }
                  : m
              ),
            };
          });
          if (event.content != null) {
            callbacksRef.current.onMessageEdited(event.conversationId, event.id, event.content);
          }
          return;
        }

        if (event.type === 'MESSAGE_DELETED') {
          if (event.id == null) return;
          setState((prev) => {
            if (prev.conversationId !== event.conversationId) return prev;
            return {
              ...prev,
              items: prev.items.filter((m) => m.id !== event.id),
            };
          });
          callbacksRef.current.onMessageDeleted(event.conversationId, event.id);
          return;
        }

        if (event.type === 'MESSAGE_REACTION_UPDATED') {
          if (event.id == null) return;
          setState((prev) => {
            if (prev.conversationId !== event.conversationId) return prev;
            return {
              ...prev,
              items: prev.items.map((m) =>
                m.id === event.id ? { ...m, reactions: event.reactions ?? [] } : m
              ),
            };
          });
          return;
        }

        if (event.type === 'CONVERSATION_MEMBERS_ADDED') {
          if (event.conversationId === activeConversationId) {
            callbacksRef.current.onMembersAddedEvent(activeConversationId);
          }
          return;
        }

        if (event.type === 'CONVERSATION_DELETED') {
          if (event.conversationId === activeConversationId) {
            callbacksRef.current.onConversationDeletedEvent(event.conversationId);
          }
        }
      }
    );

    const unsubscribeReconnect = wsManager.onReconnect(() => {
      if (activeConversationIdRef.current === activeConversationId) {
        void fetchInitialMessages(activeConversationId, { silent: true });
      }
    });

    const timers = typingTimersRef.current;
    return () => {
      unsubscribeTopic();
      unsubscribeReconnect();
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, [
    currentUser,
    activeConversationId,
    activeConversationIdRef,
    isNearBottomRef,
    fetchInitialMessages,
  ]);

  // Subscribe to STOMP /user/queue/errors so WS failures aren't silent
  useEffect(() => {
    if (!currentUser) return;
    return wsManager.subscribeToErrors((wsErr) => {
      setSendError(wsErr.message || 'Không thể xử lý yêu cầu thời gian thực.');
    });
  }, [currentUser, setSendError]);

  const isCurrentRoom =
    currentUser !== null &&
    activeConversationId !== null &&
    state.conversationId === activeConversationId;

  const messages = isCurrentRoom ? state.items : [];
  const typingUsers =
    currentUser !== null &&
    activeConversationId !== null &&
    typingState.conversationId === activeConversationId
      ? typingState.users
      : [];
  const loading = Boolean(currentUser && activeConversationId !== null && (!isCurrentRoom || !state.loaded));
  const hasMore = isCurrentRoom ? state.hasMore : false;
  const error = isCurrentRoom ? state.error : null;
  const sendError = isCurrentRoom ? state.sendError : null;

  const loadOlderMessages = useCallback(async () => {
    const convId = activeConversationIdRef.current;
    if (convId === null || loadingOlder || loading || !hasMore) return;

    const requestVersion = loadVersionRef.current;
    const container = messagesContainerRef.current;
    const prevScrollHeight = container?.scrollHeight ?? 0;
    const prevScrollTop = container?.scrollTop ?? 0;

    setLoadingOlder(true);
    try {
      const nextPage = pageRef.current + 1;
      const resultPage = await getConversationMessages(convId, nextPage, PAGE_SIZE);
      if (
        requestVersion !== loadVersionRef.current ||
        activeConversationIdRef.current !== convId
      ) {
        return;
      }

      const olderMessages = resultPage.content.slice().reverse();
      pageRef.current = resultPage.number;

      setState((prev) => {
        if (prev.conversationId !== convId) return prev;
        const existingIds = new Set(prev.items.map((m) => m.id));
        const uniqueOlder = olderMessages.filter((m) => !existingIds.has(m.id));
        return {
          ...prev,
          items: [...uniqueOlder, ...prev.items],
          hasMore: !resultPage.last,
        };
      });

      requestAnimationFrame(() => {
        if (!container) return;
        const delta = container.scrollHeight - prevScrollHeight;
        container.scrollTop = prevScrollTop + delta;
      });
    } catch (err: unknown) {
      if (requestVersion === loadVersionRef.current) {
        setSendError(getErrorMessage(err, 'Không thể tải thêm tin nhắn cũ hơn'));
      }
    } finally {
      if (requestVersion === loadVersionRef.current) {
        setLoadingOlder(false);
      }
    }
  }, [activeConversationIdRef, loadingOlder, loading, hasMore, messagesContainerRef, setSendError]);

  const reload = useCallback(() => {
    const convId = activeConversationIdRef.current;
    if (convId === null) return;
    setState({ ...EMPTY_STATE, conversationId: convId, loaded: false });
    void fetchInitialMessages(convId);
  }, [activeConversationIdRef, fetchInitialMessages]);

  const send = useCallback(
    async (text: string, attachmentIds?: number[]): Promise<boolean> => {
      const targetConversationId = activeConversationIdRef.current;
      const trimmed = text.trim();
      const ids = attachmentIds?.filter((id) => Number.isFinite(id)) ?? [];
      if (targetConversationId === null || (!trimmed && ids.length === 0) || sending) return false;

      setSending(true);
      setSendError(null);

      // 1. Try STOMP WebSocket first
      if (wsManager.sendMessage(targetConversationId, trimmed, ids)) {
        setSending(false);
        requestAnimationFrame(() => {
          callbacksRef.current.scrollToBottom(true);
          isNearBottomRef.current = true;
        });
        return true;
      }

      // 2. Fallback to REST API when WS is disconnected
      try {
        const savedMessage = await sendMessageApi(targetConversationId, trimmed, ids);
        setState((prev) => {
          if (activeConversationIdRef.current !== targetConversationId) return prev;
          const baseItems = prev.conversationId === targetConversationId ? prev.items : [];
          if (baseItems.some((m) => m.id === savedMessage.id)) return prev;
          return {
            ...prev,
            conversationId: targetConversationId,
            items: [...baseItems, savedMessage],
          };
        });

        const hasFile = savedMessage.attachments?.some((a) => a.kind === 'FILE');
        const previewText =
          savedMessage.content.trim() ||
          (hasFile
            ? '[Tệp đính kèm]'
            : savedMessage.attachments && savedMessage.attachments.length > 0
              ? '[Hình ảnh]'
              : '');
        callbacksRef.current.onMessageActivity(
          targetConversationId,
          savedMessage.id,
          previewText,
          savedMessage.createdAt
        );

        if (activeConversationIdRef.current === targetConversationId) {
          requestAnimationFrame(() => {
            if (activeConversationIdRef.current !== targetConversationId) return;
            callbacksRef.current.scrollToBottom(true);
            isNearBottomRef.current = true;
          });
        }
        return true;
      } catch (err: unknown) {
        setSendError(getErrorMessage(err, 'Không thể gửi tin nhắn. Vui lòng thử lại.'));
        return false;
      } finally {
        setSending(false);
      }
    },
    [activeConversationIdRef, isNearBottomRef, sending, setSendError]
  );

  const edit = useCallback(
    async (messageId: number, content: string): Promise<MessageResponse> => {
      const updated = await editMessageApi(messageId, content);
      setState((prev) => {
        if (prev.conversationId !== updated.conversationId) return prev;
        return {
          ...prev,
          items: prev.items.map((m) =>
            m.id === messageId
              ? { ...m, content: updated.content, editedAt: updated.editedAt }
              : m
          ),
        };
      });
      callbacksRef.current.onMessageEdited(updated.conversationId, updated.id, updated.content);
      return updated;
    },
    []
  );

  const remove = useCallback(async (message: MessageResponse): Promise<void> => {
    await deleteMessageApi(message.id);
    setState((prev) => {
      if (prev.conversationId !== message.conversationId) return prev;
      return {
        ...prev,
        items: prev.items.filter((m) => m.id !== message.id),
      };
    });
    callbacksRef.current.onMessageDeleted(message.conversationId, message.id);
  }, []);

  const react = useCallback(
    async (messageId: number, emoji: string): Promise<void> => {
      if (!currentUser) return;
      const username = currentUser.username;
      let previousReactions: ReactionSummary[] | undefined;

      // Optimistic local update for instant feedback
      setState((prev) => ({
        ...prev,
        items: prev.items.map((m) => {
          if (m.id !== messageId) return m;
          previousReactions = m.reactions;
          return {
            ...m,
            reactions: computeOptimisticReactions(m.reactions, username, emoji),
          };
        }),
      }));

      // 1. Prefer STOMP WebSocket when connected
      if (wsManager.sendReaction(messageId, emoji)) {
        return;
      }

      // 2. Fallback to REST API when WS is disconnected
      try {
        const updated = await toggleMessageReactionApi(messageId, emoji);
        setState((prev) => ({
          ...prev,
          items: prev.items.map((m) => (m.id === messageId ? { ...m, reactions: updated } : m)),
        }));
      } catch (err: unknown) {
        setState((prev) => ({
          ...prev,
          items: prev.items.map((m) =>
            m.id === messageId ? { ...m, reactions: previousReactions ?? [] } : m
          ),
        }));
        setSendError(getErrorMessage(err, 'Không thể cập nhật biểu cảm. Vui lòng thử lại.'));
      }
    },
    [currentUser, setSendError]
  );

  const reset = useCallback(() => {
    loadVersionRef.current += 1;
    setState(EMPTY_STATE);
    setTypingState({ conversationId: null, users: [] });
    typingTimersRef.current.forEach((timer) => clearTimeout(timer));
    typingTimersRef.current.clear();
    setLoadingOlder(false);
    setSending(false);
    pageRef.current = 0;
  }, []);

  return {
    messages,
    typingUsers,
    loading,
    loadingOlder,
    hasMore,
    error,
    sending,
    sendError,
    setSendError,
    loadOlderMessages,
    reload,
    send,
    edit,
    remove,
    react,
    reset,
  };
}
