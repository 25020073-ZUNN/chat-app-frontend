import type { CSSProperties } from 'react';
import { useState } from 'react';
import {
  AlertCircle,
  CheckCheck,
  Download,
  Loader2,
  MoreHorizontal,
  Pencil,
  Trash2,
} from 'lucide-react';
import { downloadAuthorizedFile } from '../api/media';
import { useAuthorizedMedia } from '../hooks/useAuthorizedMedia';
import type { AttachmentResponse, MessageResponse } from '../types/chat';
import { formatClockTime, getErrorMessage, getInitials, getTone } from '../utils/format';
import { Avatar } from './Avatar';
import { formatFileSize, getFileBadgeInfo } from '../utils/fileFormat';
import type { LightboxOriginRect } from './lucian/ImageLightbox';
import { MessageReactions } from './lucian/MessageReactions';

function MessageFileCard({ attachment }: { attachment: AttachmentResponse }) {
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const badge = getFileBadgeInfo(attachment.originalFilename);

  async function handleDownload() {
    if (downloading) return;
    setDownloading(true);
    setError(null);
    try {
      await downloadAuthorizedFile(attachment.downloadUrl, attachment.originalFilename);
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Không thể tải tệp xuống'));
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="msg-file-card">
      <span
        className="msg-file-badge"
        style={{ '--c': badge.color } as CSSProperties}
        aria-hidden="true"
      >
        {badge.label}
      </span>
      <div className="msg-file-info">
        <strong className="msg-file-name" title={attachment.originalFilename}>
          {attachment.originalFilename}
        </strong>
        <span className="msg-file-meta">
          {badge.typeLabel} · {formatFileSize(attachment.sizeBytes)}
        </span>
        {error && (
          <span className="msg-file-err" role="alert">
            {error}
          </span>
        )}
      </div>
      <button
        type="button"
        className="msg-file-download"
        onClick={() => void handleDownload()}
        disabled={downloading}
        aria-label={`Tải xuống ${attachment.originalFilename}`}
        title="Tải xuống"
      >
        {downloading ? <Loader2 size={15} className="spin-icon" /> : <Download size={15} />}
      </button>
    </div>
  );
}

interface MessageImageThumbProps {
  attachment: AttachmentResponse;
  isSingle: boolean;
  onClick: (rect: LightboxOriginRect) => void;
}

function MessageImageThumb({ attachment, isSingle, onClick }: MessageImageThumbProps) {
  const src = useAuthorizedMedia(attachment.url);

  return (
    <button
      type="button"
      className={`msg-image-tile ${isSingle ? 'single' : ''}`}
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        onClick({ left: r.left, top: r.top, width: r.width, height: r.height });
      }}
      aria-label={`Xem ảnh ${attachment.originalFilename}`}
      title={attachment.originalFilename}
    >
      {src ? (
        <img src={src} alt={attachment.originalFilename} loading="lazy" />
      ) : (
        <span className="msg-image-placeholder" aria-hidden="true" />
      )}
    </button>
  );
}

interface MessageItemProps {
  message: MessageResponse;
  currentUsername?: string | null;
  isMine: boolean;
  isGrouped: boolean;
  isLastInGroup?: boolean;
  isSeen?: boolean;
  userInitials: string;
  userAvatarUrl?: string | null;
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
  onReact?: (messageId: number, emoji: string) => void;
  onOpenImageLightbox?: (
    images: AttachmentResponse[],
    index: number,
    originRect: LightboxOriginRect
  ) => void;
}

export function MessageItem({
  message,
  currentUsername = null,
  isMine,
  isGrouped,
  isLastInGroup = true,
  isSeen = false,
  userInitials,
  userAvatarUrl,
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
  onReact,
  onOpenImageLightbox,
}: MessageItemProps) {
  const authorInitials = getInitials(message.senderUsername);
  const authorTone = getTone(message.senderUsername);
  const time = formatClockTime(message.createdAt);
  const allAttachments = message.attachments ?? [];
  const imageAttachments = allAttachments.filter((a) => a.kind === 'IMAGE');
  const fileAttachments = allAttachments.filter((a) => a.kind === 'FILE');
  const hasImages = imageAttachments.length > 0;
  const hasFiles = fileAttachments.length > 0;
  const hasMedia = hasImages || hasFiles;
  const hasText = message.content.trim().length > 0;
  const isImageOnly = hasImages && !hasFiles && !hasText;

  return (
    <article
      className={`message ${isMine ? 'mine' : ''} ${isGrouped ? 'grouped' : ''} ${
        isMenuOpen ? 'menu-active' : ''
      }`}
    >
      {!isMine &&
        (isLastInGroup ? (
          <Avatar
            initials={authorInitials}
            src={message.senderAvatarUrl}
            alt={message.senderUsername}
            tone={authorTone}
            size="sm"
          />
        ) : (
          <span className="avatar-spacer" aria-hidden="true" />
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
            <div className="bubble-anchor">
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

              <div
                className={`bubble ${hasMedia ? 'has-media' : ''} ${isImageOnly ? 'image-only' : ''}`}
                title={time}
              >
                {hasImages && (
                  <div
                    className={`msg-image-grid ${
                      imageAttachments.length === 1
                        ? 'count-1'
                        : imageAttachments.length === 2
                          ? 'count-2'
                          : 'count-multi'
                    }`}
                  >
                    {imageAttachments.map((att, idx) => (
                      <MessageImageThumb
                        key={att.id}
                        attachment={att}
                        isSingle={imageAttachments.length === 1}
                        onClick={(rect) => onOpenImageLightbox?.(imageAttachments, idx, rect)}
                      />
                    ))}
                    {isImageOnly && (
                      <span className="msg-image-time-pill" aria-hidden="true">
                        {time}
                      </span>
                    )}
                  </div>
                )}
                {hasFiles && (
                  <div className="msg-file-list">
                    {fileAttachments.map((att) => (
                      <MessageFileCard key={att.id} attachment={att} />
                    ))}
                  </div>
                )}
                {hasText && (
                  <div className={hasMedia ? 'bubble-caption' : undefined}>
                    {message.content.split('\n').map((line, idx) => (
                      <p key={idx}>{line || '\u00A0'}</p>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {onReact && (
              <MessageReactions
                reactions={message.reactions ?? []}
                currentUsername={currentUsername}
                isMine={isMine}
                onReact={(emoji) => onReact(message.id, emoji)}
              />
            )}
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
                {isMine && isSeen && (
                  <span className="read-receipt">
                    <CheckCheck size={13} strokeWidth={2.2} aria-hidden="true" />
                    <span>Đã xem</span>
                  </span>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {isMine &&
        (isLastInGroup ? (
          <Avatar
            initials={userInitials}
            src={userAvatarUrl ?? message.senderAvatarUrl}
            alt="Bạn"
            tone="teal"
            size="sm"
          />
        ) : (
          <span className="avatar-spacer" aria-hidden="true" />
        ))}
    </article>
  );
}
