import { AlertCircle, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import type { MessageResponse } from '../types/chat';
import { formatClockTime, getInitials, getTone } from '../utils/format';
import { Avatar } from './Avatar';

interface MessageItemProps {
  message: MessageResponse;
  isMine: boolean;
  isGrouped: boolean;
  isSeen?: boolean;
  userInitials: string;
  isMenuOpen: boolean;
  isEditing: boolean;
  editDraft: string;
  editLoading: boolean;
  editError: string | null;
  onToggleMenu: (messageId: number) => void;
  onStartEdit: (message: MessageResponse) => void;
  onEditDraftChange: (value: string) => void;
  onSaveEdit: (messageId: number) => void;
  onCancelEdit: () => void;
  onRequestDelete: (message: MessageResponse) => void;
}

export function MessageItem({
  message,
  isMine,
  isGrouped,
  isSeen = false,
  userInitials,
  isMenuOpen,
  isEditing,
  editDraft,
  editLoading,
  editError,
  onToggleMenu,
  onStartEdit,
  onEditDraftChange,
  onSaveEdit,
  onCancelEdit,
  onRequestDelete,
}: MessageItemProps) {
  const authorInitials = getInitials(message.senderUsername);
  const authorTone = getTone(message.senderUsername);
  const time = formatClockTime(message.createdAt);

  return (
    <article
      className={`message ${isMine ? 'mine' : ''} ${isGrouped ? 'grouped' : ''} ${
        isMenuOpen ? 'menu-active' : ''
      }`}
    >
      {!isMine &&
        (isGrouped ? (
          <span className="avatar-spacer" aria-hidden="true" />
        ) : (
          <Avatar initials={authorInitials} tone={authorTone} size="sm" />
        ))}

      <div className="message-body">
        {!isGrouped && (
          <div className="message-meta">
            <strong>{isMine ? 'Bạn' : message.senderUsername}</strong>
            <span>{time}</span>
          </div>
        )}

        {isEditing ? (
          <div className="inline-edit-box" onClick={(e) => e.stopPropagation()}>
            <textarea
              className="inline-edit-input"
              value={editDraft}
              onChange={(e) => onEditDraftChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  onSaveEdit(message.id);
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  onCancelEdit();
                }
              }}
              disabled={editLoading}
              autoFocus
              aria-label="Chỉnh sửa nội dung tin nhắn"
              placeholder="Nhập nội dung mới..."
            />
            {editError && (
              <div className="inline-edit-error" role="alert">
                <AlertCircle size={14} />
                <span>{editError}</span>
              </div>
            )}
            <div className="inline-edit-actions">
              <button
                type="button"
                className="inline-btn cancel"
                onClick={onCancelEdit}
                disabled={editLoading}
              >
                Hủy
              </button>
              <button
                type="button"
                className="inline-btn save"
                onClick={() => onSaveEdit(message.id)}
                disabled={editLoading || !editDraft.trim()}
              >
                {editLoading ? 'Đang lưu...' : 'Lưu'}
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="bubble-row">
              {isMine && (
                <div className="msg-menu-wrap" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    className="msg-menu-btn"
                    title="Tùy chọn tin nhắn"
                    aria-label="Tùy chọn tin nhắn"
                    aria-haspopup="menu"
                    aria-expanded={isMenuOpen}
                    onClick={() => onToggleMenu(message.id)}
                  >
                    <MoreHorizontal size={16} />
                  </button>

                  {isMenuOpen && (
                    <div className="msg-dropdown" role="menu">
                      <button
                        type="button"
                        role="menuitem"
                        className="msg-dropdown-item"
                        onClick={() => onStartEdit(message)}
                      >
                        <Pencil size={14} />
                        <span>Chỉnh sửa</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="msg-dropdown-item danger"
                        onClick={() => onRequestDelete(message)}
                      >
                        <Trash2 size={14} />
                        <span>Thu hồi / Xóa</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="bubble" title={time}>
                {message.content.split('\n').map((line, idx) => (
                  <p key={idx}>{line || '\u00A0'}</p>
                ))}
              </div>
            </div>

            {(message.editedAt || (isMine && isSeen)) && (
              <div className="bubble-footer">
                {message.editedAt && (
                  <span
                    className="edited-badge"
                    title={`Đã chỉnh sửa lúc ${formatClockTime(message.editedAt)}`}
                  >
                    đã chỉnh sửa
                  </span>
                )}
                {isMine && isSeen && <span className="read-receipt">Đã xem</span>}
              </div>
            )}
          </>
        )}
      </div>

      {isMine &&
        (isGrouped ? (
          <span className="avatar-spacer" aria-hidden="true" />
        ) : (
          <Avatar initials={userInitials} tone="teal" size="sm" />
        ))}
    </article>
  );
}
