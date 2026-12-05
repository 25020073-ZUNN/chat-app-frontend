import {
  AlertCircle,
  LogOut,
  MessageSquarePlus,
  Moon,
  Plus,
  Search,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import type { Theme } from '../hooks/useTheme';
import type { AuthUser } from '../types/auth';
import type { ConversationResponse, WsConnectionStatus } from '../types/chat';
import { formatTime, getConversationDisplayName, getInitials, getTone } from '../utils/format';
import { Avatar } from './Avatar';

interface SidebarProps {
  currentUser: AuthUser | null;
  userInitials: string;
  userAvatarUrl?: string | null;
  wsStatus: WsConnectionStatus;
  theme: Theme;
  conversations: ConversationResponse[];
  onlineUsers: Set<string>;
  activeConversationId: number | null;
  loading: boolean;
  error: string | null;
  query: string;
  mobileOpen: boolean;
  onQueryChange: (value: string) => void;
  onSelectConversation: (conversationId: number) => void;
  onOpenNewChat: () => void;
  onOpenProfile: () => void;
  onCloseMobile: () => void;
  onToggleTheme: () => void;
  onRetryLoad: () => void;
  onLogout: () => void;
}

export function Sidebar({
  currentUser,
  userInitials,
  userAvatarUrl,
  wsStatus,
  theme,
  conversations,
  onlineUsers,
  activeConversationId,
  loading,
  error,
  query,
  mobileOpen,
  onQueryChange,
  onSelectConversation,
  onOpenNewChat,
  onOpenProfile,
  onCloseMobile,
  onToggleTheme,
  onRetryLoad,
  onLogout,
}: SidebarProps) {
  return (
    <aside className={`chats ${mobileOpen ? 'mobile-open' : ''}`} aria-label="Danh sách hội thoại">
      <div className="sidebar-header">
        <div className="wordmark">
          CHAT<span>ZUN</span>
        </div>
        <div className="sidebar-header-actions">
          <button
            className="icon-btn primary"
            type="button"
            title="Cuộc trò chuyện mới"
            aria-label="Cuộc trò chuyện mới"
            onClick={onOpenNewChat}
          >
            <Plus size={18} />
          </button>
          <button
            className="icon-btn mobile-only"
            type="button"
            title="Đóng danh sách"
            aria-label="Đóng danh sách"
            onClick={onCloseMobile}
          >
            <X size={18} />
          </button>
        </div>
      </div>

      <label className="search-box">
        <Search size={15} aria-hidden="true" />
        <input
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Tìm cuộc trò chuyện..."
          aria-label="Tìm cuộc trò chuyện"
        />
        {query && (
          <button
            type="button"
            className="search-clear-btn"
            onClick={() => onQueryChange('')}
            aria-label="Xóa từ khóa tìm kiếm"
          >
            <X size={14} />
          </button>
        )}
      </label>

      <div className="section-label">
        <span>Hội thoại</span>
        {!loading && conversations.length > 0 && <span>{conversations.length}</span>}
      </div>

      <div className="chat-list">
        {loading && (
          <div className="skeleton-list" aria-busy="true" aria-label="Đang tải hội thoại">
            {[1, 2, 3, 4].map((item) => (
              <div key={item} className="skeleton-row">
                <div className="skeleton-avatar" />
                <div className="skeleton-lines">
                  <div className="skeleton-line short" />
                  <div className="skeleton-line long" />
                </div>
              </div>
            ))}
          </div>
        )}

        {error && (
          <div className="state-notice error" role="alert">
            <AlertCircle size={18} />
            <span>{error}</span>
            <button type="button" className="link-btn" onClick={onRetryLoad}>
              Thử lại
            </button>
          </div>
        )}

        {!loading && !error && conversations.length === 0 && (
          <div className="sidebar-empty-card">
            <span className="sidebar-empty-icon" aria-hidden="true">
              {query.trim() ? <Search size={18} /> : <MessageSquarePlus size={18} />}
            </span>
            <strong>
              {query.trim()
                ? 'Không tìm thấy kết quả'
                : 'Chưa có cuộc trò chuyện'}
            </strong>
            <span>
              {query.trim()
                ? 'Thử nhập từ khóa khác hoặc xóa bộ lọc tìm kiếm.'
                : 'Kết nối ngay với bạn bè hoặc tạo nhóm trò chuyện đầu tiên.'}
            </span>
            {query.trim() ? (
              <button
                type="button"
                className="sidebar-empty-btn"
                onClick={() => onQueryChange('')}
              >
                Xóa từ khóa
              </button>
            ) : (
              <button type="button" className="sidebar-empty-btn" onClick={onOpenNewChat}>
                <Plus size={14} />
                <span>Tạo cuộc trò chuyện mới</span>
              </button>
            )}
          </div>
        )}

        {conversations.map((conv) => {
          const displayName = getConversationDisplayName(conv);
          const initials = getInitials(displayName);
          const tone = getTone(conv.conversationId);
          const preview = conv.lastMessage || 'Chưa có tin nhắn';
          const time = formatTime(conv.updatedAt || conv.createdAt);
          const isSelected = conv.conversationId === activeConversationId;
          const isPeerOnline =
            conv.conversationType === 'DIRECT' &&
            Boolean(conv.participantUsername && onlineUsers.has(conv.participantUsername));
          const unreadCount = !isSelected ? (conv.unreadCount ?? 0) : 0;
          const unreadLabel = unreadCount > 99 ? '99+' : String(unreadCount);

          return (
            <button
              key={conv.conversationId}
              type="button"
              className={`chat-item ${isSelected ? 'selected' : ''} ${unreadCount > 0 ? 'unread' : ''}`}
              aria-current={isSelected ? 'true' : undefined}
              onClick={() => onSelectConversation(conv.conversationId)}
            >
              <Avatar
                initials={initials}
                src={conv.conversationType === 'DIRECT' ? conv.participantAvatarUrl : null}
                alt={displayName}
                tone={tone}
                online={isPeerOnline}
              />
              <span className="chat-info">
                <span className="chat-name-row">
                  <strong>{displayName}</strong>
                  <small>{time}</small>
                </span>
                <span className="chat-preview-row">
                  <span className="chat-preview">{preview}</span>
                  {unreadCount > 0 && (
                    <span
                      className="unread-badge"
                      aria-label={`${unreadCount} tin nhắn chưa đọc`}
                    >
                      {unreadLabel}
                    </span>
                  )}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="sidebar-bottom">
        <Avatar
          initials={userInitials}
          src={userAvatarUrl}
          alt={currentUser?.username}
          tone="teal"
        />
        <div className="profile-copy">
          <strong>{currentUser ? currentUser.username : 'Chưa đăng nhập'}</strong>
          <span className="ws-badge">
            <i className={`ws-dot ${wsStatus}`} />
            {currentUser
              ? wsStatus === 'connected'
                ? 'Trực tuyến'
                : wsStatus === 'connecting'
                  ? 'Đang kết nối...'
                  : 'Ngoại tuyến'
              : 'Khách'}
          </span>
        </div>
        <div className="sidebar-bottom-actions">
          <button
            className="icon-btn mobile-only"
            type="button"
            onClick={onToggleTheme}
            title={theme === 'light' ? 'Giao diện tối' : 'Giao diện sáng'}
            aria-label={theme === 'light' ? 'Giao diện tối' : 'Giao diện sáng'}
          >
            {theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}
          </button>
          {currentUser && (
            <>
              <button
                className="icon-btn"
                type="button"
                onClick={onOpenProfile}
                title="Hồ sơ & Cài đặt"
                aria-label="Hồ sơ & Cài đặt"
              >
                <Settings size={17} />
              </button>
              <button
                className="icon-btn danger"
                type="button"
                onClick={onLogout}
                title="Đăng xuất"
                aria-label="Đăng xuất"
              >
                <LogOut size={17} />
              </button>
            </>
          )}
        </div>
      </div>
    </aside>
  );
}
