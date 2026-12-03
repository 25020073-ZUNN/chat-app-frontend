import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MessageSquare, Moon, Settings, Sun } from 'lucide-react';
import './App.css';
import { logout } from './api/auth';
import {
  deleteGroupConversation,
  getCurrentUserProfile,
  leaveGroupConversation,
  markConversationRead,
  removeGroupMember,
  renameGroupConversation,
} from './api/chat';
import { getStoredUser, UNAUTHORIZED_EVENT } from './api/client';
import { clearAuthorizedMediaCache } from './api/media';
import { wsManager } from './api/websocket';
import { AddMembersModal } from './components/AddMembersModal';
import { AuthModal } from './components/AuthModal';
import { Avatar } from './components/Avatar';
import { ChatArea } from './components/ChatArea';
import { ConfirmDialog } from './components/ConfirmDialog';
import { DetailsPanel } from './components/DetailsPanel';
import { NewConversationModal } from './components/NewConversationModal';
import { ProfileModal } from './components/ProfileModal';
import { Sidebar } from './components/Sidebar';
import { useConversations } from './hooks/useConversations';
import { useGroupMembers } from './hooks/useGroupMembers';
import { useMessages } from './hooks/useMessages';
import { usePresence } from './hooks/usePresence';
import { useTheme } from './hooks/useTheme';
import type { AuthUser } from './types/auth';
import type { MemberResponse, MessageResponse, WsConnectionStatus } from './types/chat';
import { getConversationDisplayName, getErrorMessage, getInitials } from './utils/format';

export default function App() {
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() => getStoredUser());
  const [currentUserAvatarUrl, setCurrentUserAvatarUrl] = useState<string | null>(null);
  const [wsStatus, setWsStatus] = useState<WsConnectionStatus>('disconnected');

  const { theme, toggleTheme } = useTheme();
  const [query, setQuery] = useState('');
  const [detailsOpen, setDetailsOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth > 1150 : true
  );
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);

  // Modals & delete confirmation states
  const [isNewChatOpen, setIsNewChatOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isAddMemberOpen, setIsAddMemberOpen] = useState(false);
  const [deletingMessage, setDeletingMessage] = useState<MessageResponse | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleteGroupOpen, setIsDeleteGroupOpen] = useState(false);
  const [deleteGroupLoading, setDeleteGroupLoading] = useState(false);
  const [deleteGroupError, setDeleteGroupError] = useState<string | null>(null);
  const [isLeaveGroupOpen, setIsLeaveGroupOpen] = useState(false);
  const [leaveGroupLoading, setLeaveGroupLoading] = useState(false);
  const [leaveGroupError, setLeaveGroupError] = useState<string | null>(null);
  const [removingMember, setRemovingMember] = useState<MemberResponse | null>(null);
  const [removeMemberLoading, setRemoveMemberLoading] = useState(false);
  const [removeMemberError, setRemoveMemberError] = useState<string | null>(null);

  const messagesSectionRef = useRef<HTMLElement>(null);
  const isNearBottomRef = useRef(true);
  const lastMarkedReadRef = useRef<Map<number, number | null>>(new Map());
  const markReadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scrollChatToBottom = useCallback((smooth = false) => {
    const container = messagesSectionRef.current;
    if (!container) return;
    if (smooth) {
      container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
    } else {
      container.scrollTop = container.scrollHeight;
    }
    isNearBottomRef.current = true;
    setShowScrollToBottom(false);
  }, []);

  const handleMessagesScroll = useCallback(() => {
    const el = messagesSectionRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom <= 120;
    isNearBottomRef.current = nearBottom;
    setShowScrollToBottom((prev) => (prev === !nearBottom ? prev : !nearBottom));
  }, []);

  const closeRoomModals = useCallback(() => {
    setDeletingMessage(null);
    setDeleteError(null);
    setIsAddMemberOpen(false);
    setIsDeleteGroupOpen(false);
    setDeleteGroupError(null);
    setIsLeaveGroupOpen(false);
    setLeaveGroupError(null);
    setRemovingMember(null);
    setRemoveMemberError(null);
  }, []);

  const { onlineUsers, reset: resetPresence } = usePresence(currentUser);

  const refreshActiveMembersRef = useRef<((conversationId: number) => void) | null>(null);

  const conversationsState = useConversations({
    currentUser,
    onActiveConversationDeleted: closeRoomModals,
    onMemberRemoved: (conversationId) => {
      refreshActiveMembersRef.current?.(conversationId);
    },
  });

  const {
    conversations,
    activeConversation,
    activeConversationId,
    activeConversationIdRef,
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
    reset: resetConversations,
  } = conversationsState;

  const isGroup = activeConversation?.conversationType === 'GROUP';

  const {
    groupMembers,
    setGroupMembers,
    refreshMembers,
    reset: resetGroupMembers,
  } = useGroupMembers({
    currentUser,
    conversationId: activeConversationId,
    isGroup,
  });

  const handleMembersAddedEvent = useCallback(
    (conversationId: number) => {
      void refreshMembers(conversationId).then((members) => {
        if (members) {
          updateMemberCount(conversationId, members.length);
        }
      });
    },
    [refreshMembers, updateMemberCount]
  );

  useEffect(() => {
    refreshActiveMembersRef.current = (conversationId: number) => {
      if (activeConversationIdRef.current === conversationId) {
        handleMembersAddedEvent(conversationId);
      }
    };
  }, [activeConversationIdRef, handleMembersAddedEvent]);

  const handleConversationDeletedEvent = useCallback(
    (conversationId: number) => {
      removeConversation(conversationId);
      resetGroupMembers();
      closeRoomModals();
    },
    [removeConversation, resetGroupMembers, closeRoomModals]
  );

  const handleMemberRemovedEvent = useCallback(
    (conversationId: number, removedUsername: string) => {
      if (currentUser && removedUsername === currentUser.username) {
        removeConversation(conversationId);
        resetGroupMembers();
        closeRoomModals();
      } else if (activeConversationIdRef.current === conversationId) {
        handleMembersAddedEvent(conversationId);
      }
    },
    [
      currentUser,
      removeConversation,
      resetGroupMembers,
      closeRoomModals,
      activeConversationIdRef,
      handleMembersAddedEvent,
    ]
  );

  const scheduleMarkRead = useCallback(
    (conversationId: number, latestMessageId: number | null) => {
      if (!currentUser) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;

      markLocalRead(conversationId, latestMessageId);

      const alreadyMarked = lastMarkedReadRef.current.get(conversationId);
      if (
        alreadyMarked !== undefined &&
        (latestMessageId === null || (alreadyMarked !== null && alreadyMarked >= latestMessageId))
      ) {
        return;
      }

      if (markReadTimerRef.current) {
        clearTimeout(markReadTimerRef.current);
      }

      markReadTimerRef.current = setTimeout(() => {
        markReadTimerRef.current = null;
        lastMarkedReadRef.current.set(conversationId, latestMessageId);
        void markConversationRead(conversationId, latestMessageId).catch((err) => {
          console.error('Không thể đánh dấu đã đọc:', err);
        });
      }, 250);
    },
    [currentUser, markLocalRead]
  );

  const handleIncomingActiveMessage = useCallback(
    (conversationId: number, messageId: number, senderUsername: string) => {
      if (!currentUser || senderUsername === currentUser.username) return;
      scheduleMarkRead(conversationId, messageId);
    },
    [currentUser, scheduleMarkRead]
  );

  const messagesState = useMessages({
    currentUser,
    activeConversationId,
    activeConversationIdRef,
    messagesContainerRef: messagesSectionRef,
    isNearBottomRef,
    scrollToBottom: scrollChatToBottom,
    onMessageActivity: recordMessageActivity,
    onMessageEdited: recordMessageEdited,
    onMessageDeleted: recordMessageDeleted,
    onMembersAddedEvent: handleMembersAddedEvent,
    onConversationDeletedEvent: handleConversationDeletedEvent,
    onConversationReadEvent: handleReadReceiptEvent,
    onConversationUpdatedEvent: renameConversationLocal,
    onMemberRemovedEvent: handleMemberRemovedEvent,
    onIncomingActiveMessage: handleIncomingActiveMessage,
  });

  const { reset: resetMessages } = messagesState;

  const latestActiveMessageId =
    messagesState.messages.length > 0
      ? messagesState.messages[messagesState.messages.length - 1].id
      : (activeConversation?.lastMessageId ?? null);

  // Mark active conversation read when opened or when tab becomes visible
  useEffect(() => {
    if (!currentUser || activeConversationId === null) return;
    if (messagesState.loading) return;

    const hasUnread = (activeConversation?.unreadCount ?? 0) > 0;
    const needsReadSync =
      hasUnread ||
      (latestActiveMessageId !== null &&
        (activeConversation?.lastReadMessageId == null ||
          activeConversation.lastReadMessageId < latestActiveMessageId));

    if (needsReadSync) {
      scheduleMarkRead(activeConversationId, latestActiveMessageId);
    }

    function handleVisibilityChange() {
      if (document.visibilityState === 'visible' && activeConversationId !== null) {
        scheduleMarkRead(activeConversationId, latestActiveMessageId);
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [
    currentUser,
    activeConversationId,
    activeConversation?.unreadCount,
    activeConversation?.lastReadMessageId,
    latestActiveMessageId,
    messagesState.loading,
    scheduleMarkRead,
  ]);

  // Sync browser tab title with total unread count
  useEffect(() => {
    const totalUnread = conversations.reduce((sum, c) => sum + (c.unreadCount ?? 0), 0);
    document.title = totalUnread > 0 ? `(${totalUnread}) CHATZUN` : 'CHATZUN';
    return () => {
      document.title = 'CHATZUN';
    };
  }, [conversations]);

  const resetAllSessionState = useCallback(() => {
    if (markReadTimerRef.current) {
      clearTimeout(markReadTimerRef.current);
      markReadTimerRef.current = null;
    }
    lastMarkedReadRef.current.clear();
    clearAuthorizedMediaCache();
    wsManager.disconnect();
    setCurrentUser(null);
    setCurrentUserAvatarUrl(null);
    resetConversations();
    resetMessages();
    resetGroupMembers();
    resetPresence();
    setQuery('');
    setSidebarOpen(false);
    setShowScrollToBottom(false);
    setIsNewChatOpen(false);
    setIsProfileOpen(false);
    closeRoomModals();
  }, [resetConversations, resetMessages, resetGroupMembers, resetPresence, closeRoomModals]);

  // Listen for 401 Unauthorized
  useEffect(() => {
    window.addEventListener(UNAUTHORIZED_EVENT, resetAllSessionState);
    return () => {
      window.removeEventListener(UNAUTHORIZED_EVENT, resetAllSessionState);
    };
  }, [resetAllSessionState]);

  // Manage WebSocket connection lifecycle & hydrate profile avatar per logged-in user
  useEffect(() => {
    if (!currentUser?.token) {
      wsManager.disconnect();
      return;
    }

    let cancelled = false;
    void getCurrentUserProfile()
      .then((profile) => {
        if (!cancelled) {
          setCurrentUserAvatarUrl(profile.avatarUrl ?? null);
        }
      })
      .catch(() => {
        // Non-blocking: default initials avatar remains shown
      });

    const unsubscribeStatus = wsManager.onStatusChange(setWsStatus);
    wsManager.connect(currentUser.token);

    return () => {
      cancelled = true;
      unsubscribeStatus();
      wsManager.disconnect();
    };
  }, [currentUser]);

  const activeChatDisplayName = useMemo(
    () => getConversationDisplayName(activeConversation),
    [activeConversation]
  );

  const isGroupOwner = useMemo(() => {
    if (!activeConversation || activeConversation.conversationType !== 'GROUP' || !currentUser) {
      return false;
    }
    return activeConversation.ownerUsername === currentUser.username;
  }, [activeConversation, currentUser]);

  const filteredConversations = useMemo(() => {
    if (!query.trim()) return conversations;
    const q = query.toLowerCase();
    return conversations.filter((c) => {
      const name = getConversationDisplayName(c).toLowerCase();
      const last = (c.lastMessage || '').toLowerCase();
      return name.includes(q) || last.includes(q);
    });
  }, [conversations, query]);

  const userInitials = useMemo(
    () => (currentUser?.username ? getInitials(currentUser.username) : 'ZU'),
    [currentUser]
  );

  const showDetailsPanel = Boolean(detailsOpen && activeConversation);

  function handleLogout() {
    logout();
    resetAllSessionState();
  }

  function handleMembersAdded(updatedMembers: MemberResponse[]) {
    setGroupMembers(updatedMembers);
    if (activeConversationId !== null) {
      updateMemberCount(activeConversationId, updatedMembers.length);
    }
  }

  async function handleExecuteDeleteMessage() {
    if (!deletingMessage || deleteLoading) return;

    setDeleteLoading(true);
    setDeleteError(null);
    try {
      await messagesState.remove(deletingMessage);
      setDeletingMessage(null);
    } catch (err: unknown) {
      setDeleteError(getErrorMessage(err, 'Không thể xóa tin nhắn'));
    } finally {
      setDeleteLoading(false);
    }
  }

  async function handleExecuteDeleteGroup() {
    if (activeConversationId === null || deleteGroupLoading) return;

    setDeleteGroupLoading(true);
    setDeleteGroupError(null);
    try {
      const deletedId = activeConversationId;
      await deleteGroupConversation(deletedId);
      removeConversation(deletedId);
      resetGroupMembers();
      setIsDeleteGroupOpen(false);
    } catch (err: unknown) {
      setDeleteGroupError(getErrorMessage(err, 'Không thể xóa nhóm trò chuyện'));
    } finally {
      setDeleteGroupLoading(false);
    }
  }

  async function handleRenameGroup(conversationId: number, newName: string) {
    const updated = await renameGroupConversation(conversationId, newName);
    renameConversationLocal(conversationId, updated.name ?? newName);
  }

  async function handleExecuteLeaveGroup() {
    if (activeConversationId === null || leaveGroupLoading) return;

    setLeaveGroupLoading(true);
    setLeaveGroupError(null);
    try {
      const leftId = activeConversationId;
      await leaveGroupConversation(leftId);
      removeConversation(leftId);
      resetGroupMembers();
      closeRoomModals();
    } catch (err: unknown) {
      setLeaveGroupError(getErrorMessage(err, 'Không thể rời nhóm trò chuyện'));
    } finally {
      setLeaveGroupLoading(false);
    }
  }

  async function handleExecuteRemoveMember() {
    if (activeConversationId === null || !removingMember || removeMemberLoading) return;

    setRemoveMemberLoading(true);
    setRemoveMemberError(null);
    try {
      const convId = activeConversationId;
      const targetUserId = removingMember.userId;
      await removeGroupMember(convId, targetUserId);
      const nextMembers = groupMembers.filter((m) => m.userId !== targetUserId);
      setGroupMembers(nextMembers);
      updateMemberCount(convId, nextMembers.length);
      setRemovingMember(null);
    } catch (err: unknown) {
      setRemoveMemberError(getErrorMessage(err, 'Không thể xóa thành viên khỏi nhóm'));
    } finally {
      setRemoveMemberLoading(false);
    }
  }

  return (
    <div className={`app theme-${theme}`}>
      <div className={`shell ${showDetailsPanel ? '' : 'details-closed'}`}>
        <nav className="rail" aria-label="Điều hướng chính">
          <div className="brand-mark">z.</div>
          <button
            type="button"
            className="rail-btn active"
            title="Hội thoại"
            aria-label="Hội thoại"
          >
            <MessageSquare size={19} />
          </button>
          <div className="rail-spacer" />
          <button
            type="button"
            className="rail-btn"
            onClick={toggleTheme}
            title={theme === 'light' ? 'Chuyển sang giao diện tối' : 'Chuyển sang giao diện sáng'}
            aria-label={
              theme === 'light' ? 'Chuyển sang giao diện tối' : 'Chuyển sang giao diện sáng'
            }
          >
            {theme === 'light' ? <Moon size={19} /> : <Sun size={19} />}
          </button>
          {currentUser && (
            <button
              type="button"
              className={`rail-btn ${isProfileOpen ? 'active' : ''}`}
              onClick={() => setIsProfileOpen(true)}
              title="Hồ sơ & Cài đặt"
              aria-label="Hồ sơ & Cài đặt"
            >
              <Settings size={19} />
            </button>
          )}
          <button
            type="button"
            className="rail-avatar-btn"
            onClick={() => {
              if (currentUser) setIsProfileOpen(true);
            }}
            title={currentUser ? `Hồ sơ của ${currentUser.username}` : 'Hồ sơ'}
            aria-label="Mở hồ sơ cá nhân"
            disabled={!currentUser}
          >
            <Avatar
              initials={userInitials}
              src={currentUserAvatarUrl}
              alt={currentUser?.username}
              tone="teal"
              size="sm"
            />
          </button>
        </nav>

        {sidebarOpen && (
          <div
            className="drawer-scrim sidebar-scrim"
            aria-hidden="true"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        <Sidebar
          currentUser={currentUser}
          userInitials={userInitials}
          userAvatarUrl={currentUserAvatarUrl}
          wsStatus={wsStatus}
          theme={theme}
          conversations={filteredConversations}
          onlineUsers={onlineUsers}
          activeConversationId={activeConversationId}
          loading={conversationsState.loading}
          error={conversationsState.error}
          query={query}
          mobileOpen={sidebarOpen}
          onQueryChange={setQuery}
          onSelectConversation={(id) => {
            selectConversation(id);
            setSidebarOpen(false);
            setShowScrollToBottom(false);
          }}
          onOpenNewChat={() => setIsNewChatOpen(true)}
          onOpenProfile={() => {
            setIsProfileOpen(true);
            setSidebarOpen(false);
          }}
          onCloseMobile={() => setSidebarOpen(false)}
          onToggleTheme={toggleTheme}
          onRetryLoad={() => {
            void refreshConversations({ showLoading: true });
          }}
          onLogout={handleLogout}
        />

        <ChatArea
          key={`${currentUser?.username ?? 'guest'}-${activeConversationId ?? 'none'}`}
          currentUser={currentUser}
          userInitials={userInitials}
          userAvatarUrl={currentUserAvatarUrl}
          activeConversation={activeConversation}
          onlineUsers={onlineUsers}
          typingUsers={messagesState.typingUsers}
          wsStatus={wsStatus}
          detailsOpen={showDetailsPanel}
          showScrollToBottom={showScrollToBottom}
          messages={messagesState.messages}
          loadingMessages={messagesState.loading}
          loadingOlder={messagesState.loadingOlder}
          hasMoreMessages={messagesState.hasMore}
          messagesError={messagesState.error}
          sending={messagesState.sending}
          sendError={messagesState.sendError}
          messagesSectionRef={messagesSectionRef}
          onMessagesScroll={handleMessagesScroll}
          onJumpToLatest={() => scrollChatToBottom(true)}
          onToggleSidebar={() => setSidebarOpen((open) => !open)}
          onToggleDetails={() => setDetailsOpen((open) => !open)}
          onDismissSendError={() => messagesState.setSendError(null)}
          onReloadMessages={messagesState.reload}
          onLoadOlderMessages={() => {
            void messagesState.loadOlderMessages();
          }}
          onSendMessage={messagesState.send}
          onEditMessage={messagesState.edit}
          onReactMessage={messagesState.react}
          onRequestDeleteMessage={(msg) => {
            setDeletingMessage(msg);
            setDeleteError(null);
          }}
          onOpenNewChat={() => setIsNewChatOpen(true)}
        />

        {showDetailsPanel && activeConversation && (
          <>
            <div
              className="drawer-scrim details-scrim"
              aria-hidden="true"
              onClick={() => setDetailsOpen(false)}
            />
            <DetailsPanel
              conversation={activeConversation}
              currentUser={currentUser}
              userInitials={userInitials}
              userAvatarUrl={currentUserAvatarUrl}
              groupMembers={groupMembers}
              onlineUsers={onlineUsers}
              isGroupOwner={isGroupOwner}
              onClose={() => setDetailsOpen(false)}
              onOpenAddMember={() => setIsAddMemberOpen(true)}
              onRenameGroup={handleRenameGroup}
              onRequestRemoveMember={(member) => {
                setRemoveMemberError(null);
                setRemovingMember(member);
              }}
              onOpenLeaveGroup={() => {
                setLeaveGroupError(null);
                setIsLeaveGroupOpen(true);
              }}
              onOpenDeleteGroup={() => {
                setDeleteGroupError(null);
                setIsDeleteGroupOpen(true);
              }}
            />
          </>
        )}
      </div>

      {!currentUser && (
        <AuthModal
          theme={theme}
          onToggleTheme={toggleTheme}
          onSuccess={(user) => setCurrentUser(user)}
        />
      )}

      {isNewChatOpen && currentUser && (
        <NewConversationModal
          onClose={() => setIsNewChatOpen(false)}
          onCreated={(newConv) => {
            setIsNewChatOpen(false);
            handleConversationCreated(newConv);
            setSidebarOpen(false);
          }}
          currentUsername={currentUser.username}
        />
      )}

      {deletingMessage && (
        <ConfirmDialog
          titleId="delete-confirm-title"
          title="Thu hồi / Xóa tin nhắn?"
          description="Tin nhắn này sẽ được xóa khỏi cuộc trò chuyện đối với tất cả thành viên."
          previewText={`"${deletingMessage.content}"`}
          confirmLabel="Xóa tin nhắn"
          loadingLabel="Đang xóa..."
          loading={deleteLoading}
          error={deleteError}
          onCancel={() => setDeletingMessage(null)}
          onConfirm={() => {
            void handleExecuteDeleteMessage();
          }}
        />
      )}

      {isAddMemberOpen &&
        activeConversation &&
        activeConversation.conversationType === 'GROUP' &&
        currentUser && (
          <AddMembersModal
            conversationId={activeConversation.conversationId}
            groupName={activeChatDisplayName}
            existingMemberUsernames={groupMembers.map((m) => m.username)}
            currentUsername={currentUser.username}
            onClose={() => setIsAddMemberOpen(false)}
            onMembersAdded={handleMembersAdded}
          />
        )}

      {isDeleteGroupOpen && activeConversation && (
        <ConfirmDialog
          titleId="delete-group-confirm-title"
          title="Xóa nhóm trò chuyện?"
          description={
            <>
              Bạn có chắc chắn muốn xóa nhóm <strong>"{activeChatDisplayName}"</strong>? Sau khi
              xóa, tất cả thành viên sẽ không thể gửi tin nhắn hay truy cập nhóm này nữa.
            </>
          }
          previewText="Thao tác này là vĩnh viễn và không thể hoàn tác."
          confirmLabel="Xóa nhóm"
          loadingLabel="Đang xóa..."
          loading={deleteGroupLoading}
          error={deleteGroupError}
          onCancel={() => setIsDeleteGroupOpen(false)}
          onConfirm={() => {
            void handleExecuteDeleteGroup();
          }}
        />
      )}

      {isLeaveGroupOpen && activeConversation && (
        <ConfirmDialog
          titleId="leave-group-confirm-title"
          title="Rời khỏi nhóm trò chuyện?"
          description={
            <>
              Bạn có chắc chắn muốn rời khỏi nhóm <strong>"{activeChatDisplayName}"</strong>? Bạn
              sẽ cần được thành viên khác mời lại nếu muốn tham gia tiếp.
            </>
          }
          confirmLabel="Rời nhóm"
          loadingLabel="Đang rời..."
          loading={leaveGroupLoading}
          error={leaveGroupError}
          onCancel={() => setIsLeaveGroupOpen(false)}
          onConfirm={() => {
            void handleExecuteLeaveGroup();
          }}
        />
      )}

      {removingMember && activeConversation && (
        <ConfirmDialog
          titleId="remove-member-confirm-title"
          title="Xóa thành viên khỏi nhóm?"
          description={
            <>
              Bạn có chắc chắn muốn xóa <strong>{removingMember.username}</strong> khỏi nhóm{' '}
              <strong>"{activeChatDisplayName}"</strong>?
            </>
          }
          confirmLabel="Xóa thành viên"
          loadingLabel="Đang xóa..."
          loading={removeMemberLoading}
          error={removeMemberError}
          onCancel={() => setRemovingMember(null)}
          onConfirm={() => {
            void handleExecuteRemoveMember();
          }}
        />
      )}

      {isProfileOpen && currentUser && (
        <ProfileModal
          currentUsername={currentUser.username}
          theme={theme}
          onToggleTheme={toggleTheme}
          onAvatarChange={setCurrentUserAvatarUrl}
          onClose={() => setIsProfileOpen(false)}
        />
      )}
    </div>
  );
}
