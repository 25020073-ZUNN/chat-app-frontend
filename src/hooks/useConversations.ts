import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getConversations } from '../api/chat';
import { wsManager } from '../api/websocket';
import type { AuthUser } from '../types/auth';
import type { ConversationResponse, WsChatMessageEvent } from '../types/chat';
import { getErrorMessage } from '../utils/format';
import {
  applyConversationRead,
  applyConversationRenamed,
  applyMessageActivity,
  applyMessageEdited,
  clearConversationUnread,
  isLatestMessage,
  orderConversationsByActivity,
  removeConversationById,
  upsertConversation,
} from './conversationState';

interface UseConversationsOptions {
  currentUser: AuthUser | null;
  onActiveConversationDeleted?: () => void;
  onMemberRemoved?: (conversationId: number, removedUsername: string) => void;
}

export function useConversations({
  currentUser,
  onActiveConversationDeleted,
  onMemberRemoved,
}: UseConversationsOptions) {
  const [conversations, setConversations] = useState<ConversationResponse[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeConversationIdRef = useRef<number | null>(null);
  const conversationsRef = useRef<ConversationResponse[]>([]);
  const refreshVersionRef = useRef(0);
  const onDeletedRef = useRef(onActiveConversationDeleted);
  const onMemberRemovedRef = useRef(onMemberRemoved);

  useEffect(() => {
    onDeletedRef.current = onActiveConversationDeleted;
  }, [onActiveConversationDeleted]);

  useEffect(() => {
    onMemberRemovedRef.current = onMemberRemoved;
  }, [onMemberRemoved]);

  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  const selectConversation = useCallback((conversationId: number | null) => {
    activeConversationIdRef.current = conversationId;
    setActiveConversationId(conversationId);
  }, []);

  const refreshConversations = useCallback(
    async (options?: { showLoading?: boolean; autoSelectFirst?: boolean }) => {
      const requestVersion = ++refreshVersionRef.current;
      if (options?.showLoading) {
        setLoading(true);
        setError(null);
      }

      try {
        const data = await getConversations();
        if (requestVersion !== refreshVersionRef.current) return;
        const ordered = orderConversationsByActivity(data);
        setConversations(ordered);
        setError(null);

        if (options?.autoSelectFirst) {
          if (ordered.length > 0) {
            setActiveConversationId((prev) => {
              if (prev !== null && ordered.some((c) => c.conversationId === prev)) {
                activeConversationIdRef.current = prev;
                return prev;
              }
              const nextId = ordered[0].conversationId;
              activeConversationIdRef.current = nextId;
              return nextId;
            });
          } else {
            selectConversation(null);
          }
        } else if (
          activeConversationIdRef.current !== null &&
          !ordered.some((c) => c.conversationId === activeConversationIdRef.current)
        ) {
          selectConversation(null);
          onDeletedRef.current?.();
        }
      } catch (err: unknown) {
        if (requestVersion !== refreshVersionRef.current) return;
        if (options?.showLoading) {
          setError(getErrorMessage(err, 'Không thể tải danh sách cuộc trò chuyện'));
        } else {
          console.error('Không thể đồng bộ danh sách cuộc trò chuyện:', err);
        }
      } finally {
        if (options?.showLoading && requestVersion === refreshVersionRef.current) {
          setLoading(false);
        }
      }
    },
    [selectConversation]
  );

  // Initial load when user logs in
  useEffect(() => {
    if (!currentUser) return;
    let cancelled = false;
    const requestVersion = ++refreshVersionRef.current;

    getConversations()
      .then((data) => {
        if (cancelled || requestVersion !== refreshVersionRef.current) return;
        const ordered = orderConversationsByActivity(data);
        setConversations(ordered);
        setError(null);
        if (ordered.length > 0) {
          setActiveConversationId((prev) => {
            if (prev !== null && ordered.some((c) => c.conversationId === prev)) {
              activeConversationIdRef.current = prev;
              return prev;
            }
            const nextId = ordered[0].conversationId;
            activeConversationIdRef.current = nextId;
            return nextId;
          });
        } else {
          selectConversation(null);
        }
      })
      .catch((err: unknown) => {
        if (cancelled || requestVersion !== refreshVersionRef.current) return;
        setError(getErrorMessage(err, 'Không thể tải danh sách cuộc trò chuyện'));
      });

    return () => {
      cancelled = true;
    };
  }, [currentUser, selectConversation]);

  // Account-level realtime updates (/user/queue/conversations)
  useEffect(() => {
    if (!currentUser) return;

    const unsubscribeAccount = wsManager.subscribeToAccountEvents((event: WsChatMessageEvent) => {
      if (event.type === 'MESSAGE_CREATED') {
        if (event.id != null && event.createdAt) {
          const exists = conversationsRef.current.some(
            (c) => c.conversationId === event.conversationId
          );
          if (exists) {
            const shouldIncrementUnread =
              event.conversationId !== activeConversationIdRef.current &&
              Boolean(event.sender) &&
              event.sender !== currentUser.username;
            const hasFile = event.attachments?.some((a) => a.kind === 'FILE');
            const previewText =
              event.content?.trim() ||
              (hasFile
                ? '[Tệp đính kèm]'
                : event.attachments && event.attachments.length > 0
                  ? '[Hình ảnh]'
                  : '');
            setConversations((prev) =>
              applyMessageActivity(
                prev,
                event.conversationId,
                event.id!,
                previewText,
                event.createdAt!,
                { incrementUnread: shouldIncrementUnread }
              ).list
            );
          } else {
            void refreshConversations();
          }
        }
        return;
      }

      if (event.type === 'CONVERSATION_READ') {
        if (event.sender) {
          setConversations((prev) =>
            applyConversationRead(
              prev,
              event.conversationId,
              event.sender!,
              currentUser.username,
              event.id ?? null
            )
          );
        }
        return;
      }

      if (event.type === 'CONVERSATION_UPDATED') {
        if (event.content) {
          setConversations((prev) =>
            applyConversationRenamed(prev, event.conversationId, event.content!)
          );
        } else {
          void refreshConversations();
        }
        return;
      }

      if (event.type === 'CONVERSATION_MEMBER_REMOVED') {
        const removedUsername = event.content || '';
        if (removedUsername === currentUser.username) {
          setConversations((prev) => removeConversationById(prev, event.conversationId));
          if (activeConversationIdRef.current === event.conversationId) {
            selectConversation(null);
            onDeletedRef.current?.();
          }
        } else {
          setConversations((prev) =>
            prev.map((c) =>
              c.conversationId === event.conversationId && c.memberCount != null
                ? { ...c, memberCount: Math.max(0, c.memberCount - 1) }
                : c
            )
          );
          onMemberRemovedRef.current?.(event.conversationId, removedUsername);
        }
        return;
      }

      if (event.type === 'MESSAGE_UPDATED') {
        if (event.id != null && event.content != null) {
          setConversations((prev) =>
            applyMessageEdited(prev, event.conversationId, event.id!, event.content!)
          );
        }
        return;
      }

      if (event.type === 'MESSAGE_DELETED') {
        if (
          event.id != null &&
          isLatestMessage(conversationsRef.current, event.conversationId, event.id)
        ) {
          void refreshConversations();
        }
        return;
      }

      if (event.type === 'CONVERSATION_DELETED') {
        setConversations((prev) => removeConversationById(prev, event.conversationId));
        if (activeConversationIdRef.current === event.conversationId) {
          selectConversation(null);
          onDeletedRef.current?.();
        }
        return;
      }

      if (event.type === 'CONVERSATION_CREATED' || event.type === 'CONVERSATION_MEMBERS_ADDED') {
        void refreshConversations();
      }
    });

    const unsubscribeReconnect = wsManager.onReconnect(() => {
      void refreshConversations();
    });

    return () => {
      unsubscribeAccount();
      unsubscribeReconnect();
    };
  }, [currentUser, refreshConversations, selectConversation]);

  const handleConversationCreated = useCallback(
    (conversation: ConversationResponse) => {
      setConversations((prev) => upsertConversation(prev, conversation));
      selectConversation(conversation.conversationId);
    },
    [selectConversation]
  );

  const recordMessageActivity = useCallback(
    (conversationId: number, messageId: number, content: string, createdAt: string) => {
      setConversations((prev) =>
        applyMessageActivity(prev, conversationId, messageId, content, createdAt).list
      );
    },
    []
  );

  const recordMessageEdited = useCallback(
    (conversationId: number, messageId: number, content: string) => {
      setConversations((prev) => applyMessageEdited(prev, conversationId, messageId, content));
    },
    []
  );

  const recordMessageDeleted = useCallback(
    (conversationId: number, messageId: number) => {
      if (isLatestMessage(conversationsRef.current, conversationId, messageId)) {
        void refreshConversations();
      }
    },
    [refreshConversations]
  );

  const updateMemberCount = useCallback((conversationId: number, memberCount: number) => {
    setConversations((prev) =>
      prev.map((c) => (c.conversationId === conversationId ? { ...c, memberCount } : c))
    );
  }, []);

  const markLocalRead = useCallback(
    (conversationId: number, lastReadMessageId?: number | null) => {
      setConversations((prev) => clearConversationUnread(prev, conversationId, lastReadMessageId));
    },
    []
  );

  const handleReadReceiptEvent = useCallback(
    (conversationId: number, readerUsername: string, lastReadMessageId: number | null) => {
      if (!currentUser) return;
      setConversations((prev) =>
        applyConversationRead(
          prev,
          conversationId,
          readerUsername,
          currentUser.username,
          lastReadMessageId
        )
      );
    },
    [currentUser]
  );

  const renameConversationLocal = useCallback((conversationId: number, name: string) => {
    setConversations((prev) => applyConversationRenamed(prev, conversationId, name));
  }, []);

  const removeConversation = useCallback(
    (conversationId: number) => {
      setConversations((prev) => removeConversationById(prev, conversationId));
      if (activeConversationIdRef.current === conversationId) {
        selectConversation(null);
      }
    },
    [selectConversation]
  );

  const reset = useCallback(() => {
    refreshVersionRef.current += 1;
    setConversations([]);
    selectConversation(null);
    setLoading(false);
    setError(null);
  }, [selectConversation]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.conversationId === activeConversationId) ?? null,
    [conversations, activeConversationId]
  );

  return {
    conversations,
    activeConversation,
    activeConversationId,
    activeConversationIdRef,
    loading,
    error,
    selectConversation,
    refreshConversations,
    handleConversationCreated,
    recordMessageActivity,
    recordMessageEdited,
    recordMessageDeleted,
    updateMemberCount,
    markLocalRead,
    handleReadReceiptEvent,
    renameConversationLocal,
    removeConversation,
    reset,
  };
}
