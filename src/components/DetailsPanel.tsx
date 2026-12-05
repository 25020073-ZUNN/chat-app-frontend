import { useState } from 'react';
import {
  Calendar,
  Check,
  Crown,
  LogOut,
  Pencil,
  Shield,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { AuthUser } from '../types/auth';
import type { ConversationResponse, MemberResponse } from '../types/chat';
import {
  formatDayLabel,
  getConversationDisplayName,
  getErrorMessage,
  getInitials,
  getTone,
} from '../utils/format';
import { Avatar } from './Avatar';

interface DetailsPanelProps {
  conversation: ConversationResponse;
  currentUser: AuthUser | null;
  userInitials: string;
  userAvatarUrl?: string | null;
  groupMembers: MemberResponse[];
  onlineUsers: Set<string>;
  isGroupOwner: boolean;
  onClose: () => void;
  onOpenAddMember: () => void;
  onRenameGroup: (conversationId: number, newName: string) => Promise<void>;
  onRequestRemoveMember: (member: MemberResponse) => void;
  onOpenLeaveGroup: () => void;
  onOpenDeleteGroup: () => void;
}

export function DetailsPanel({
  conversation,
  currentUser,
  userInitials,
  userAvatarUrl,
  groupMembers,
  onlineUsers,
  isGroupOwner,
  onClose,
  onOpenAddMember,
  onRenameGroup,
  onRequestRemoveMember,
  onOpenLeaveGroup,
  onOpenDeleteGroup,
}: DetailsPanelProps) {
  const displayName = getConversationDisplayName(conversation);
  const memberCount =
    conversation.conversationType === 'DIRECT'
      ? 2
      : (conversation.memberCount ?? (groupMembers.length > 0 ? groupMembers.length : '—'));

  const isGroup = conversation.conversationType === 'GROUP';
  const currentMember = groupMembers.find((m) => m.username === currentUser?.username);
  const canManageGroup = isGroup && (isGroupOwner || currentMember?.role === 'ADMIN');
  const canLeaveGroup = isGroup && (!isGroupOwner || groupMembers.length <= 1);

  const [renamingConversationId, setRenamingConversationId] = useState<number | null>(null);
  const [renameDraft, setRenameDraft] = useState(displayName);
  const [renameLoading, setRenameLoading] = useState(false);
  const [renameError, setRenameError] = useState<string | null>(null);

  const isRenaming = renamingConversationId === conversation.conversationId;

  async function handleSaveRename() {
    const trimmed = renameDraft.trim();
    if (!trimmed) {
      setRenameError('Tên nhóm không được để trống');
      return;
    }
    if (trimmed === displayName) {
      setRenamingConversationId(null);
      setRenameError(null);
      return;
    }
    setRenameLoading(true);
    setRenameError(null);
    try {
      await onRenameGroup(conversation.conversationId, trimmed);
      setRenamingConversationId(null);
    } catch (err: unknown) {
      setRenameError(getErrorMessage(err, 'Không thể đổi tên nhóm'));
    } finally {
      setRenameLoading(false);
    }
  }

  const isPeerOnline =
    conversation.conversationType === 'DIRECT' &&
    Boolean(
      conversation.participantUsername && onlineUsers.has(conversation.participantUsername)
    );

  return (
    <aside className="details" aria-label="Chi tiết cuộc trò chuyện">
      <div className="details-head details-panel-bar">
        <span className="details-head-title">Thông tin hội thoại</span>
        <button
          className="icon-btn"
          type="button"
          onClick={onClose}
          aria-label="Đóng chi tiết"
        >
          <X size={18} />
        </button>
      </div>

      <div className="details-body">
        <div className="details-profile">
          <Avatar
            initials={getInitials(displayName)}
            src={
              conversation.conversationType === 'DIRECT'
                ? conversation.participantAvatarUrl
                : null
            }
            alt={displayName}
            tone={getTone(conversation.conversationId)}
            size="lg"
            online={isPeerOnline}
          />

          {isRenaming ? (
            <div className="details-rename-form">
              <input
                type="text"
                className="details-rename-input"
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleSaveRename();
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    setRenamingConversationId(null);
                    setRenameDraft(displayName);
                    setRenameError(null);
                  }
                }}
                maxLength={80}
                disabled={renameLoading}
                autoFocus
                aria-label="Tên nhóm mới"
                placeholder="Nhập tên nhóm..."
              />
              <div className="details-rename-actions">
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => {
                    setRenamingConversationId(null);
                    setRenameDraft(displayName);
                    setRenameError(null);
                  }}
                  disabled={renameLoading}
                  aria-label="Hủy đổi tên"
                >
                  <X size={15} />
                </button>
                <button
                  type="button"
                  className="icon-btn primary"
                  onClick={() => {
                    void handleSaveRename();
                  }}
                  disabled={renameLoading || !renameDraft.trim()}
                  aria-label="Lưu tên nhóm"
                >
                  <Check size={15} />
                </button>
              </div>
              {renameError && (
                <p className="details-rename-error" role="alert">
                  {renameError}
                </p>
              )}
            </div>
          ) : (
            <div className="details-title-row">
              <h2 className="details-title">{displayName}</h2>
              {canManageGroup && (
                <button
                  type="button"
                  className="icon-btn details-rename-btn"
                  onClick={() => {
                    setRenameDraft(displayName);
                    setRenameError(null);
                    setRenamingConversationId(conversation.conversationId);
                  }}
                  title="Đổi tên nhóm"
                  aria-label="Đổi tên nhóm"
                >
                  <Pencil size={14} />
                </button>
              )}
            </div>
          )}

          <span className={`details-status-pill ${isPeerOnline ? 'online' : ''}`}>
            {isPeerOnline && <span className="presence-dot-inline" aria-hidden="true" />}
            {conversation.conversationType === 'DIRECT'
              ? isPeerOnline
                ? 'Đang hoạt động'
                : 'Trò chuyện trực tiếp'
              : 'Nhóm trò chuyện'}
          </span>
        </div>

        <div className="stats-grid">
          <div className="stat-box">
            <div className="stat-box-top">
              <Users size={14} aria-hidden="true" />
              <span>Thành viên</span>
            </div>
            <strong>{memberCount}</strong>
          </div>
          <div className="stat-box">
            <div className="stat-box-top">
              <Calendar size={14} aria-hidden="true" />
              <span>Ngày tạo</span>
            </div>
            <strong>{formatDayLabel(conversation.createdAt) || '—'}</strong>
          </div>
        </div>

        <div className="detail-section">
          <div className="detail-section-head">
            <span>Danh sách thành viên</span>
            {isGroup && (
              <button
                className="details-add-member-btn"
                type="button"
                title="Thêm thành viên vào nhóm"
                aria-label="Thêm thành viên vào nhóm"
                onClick={onOpenAddMember}
              >
                <UserPlus size={14} />
                <span>Thêm</span>
              </button>
            )}
          </div>

          <div className="member-list">
            {conversation.conversationType === 'DIRECT' ? (
              <>
                <div className="member-row">
                  <Avatar
                    initials={userInitials}
                    src={userAvatarUrl}
                    alt={currentUser?.username}
                    tone="teal"
                    size="sm"
                    online={Boolean(currentUser?.username && onlineUsers.has(currentUser.username))}
                  />
                  <div className="member-info">
                    <div className="member-name-line">
                      <strong>{currentUser?.username}</strong>
                      <span className="role-pill self">Bạn</span>
                    </div>
                    <small>Trực tuyến</small>
                  </div>
                </div>
                {conversation.participantUsername && (
                  <div className="member-row">
                    <Avatar
                      initials={getInitials(conversation.participantUsername)}
                      src={conversation.participantAvatarUrl}
                      alt={conversation.participantUsername}
                      tone={getTone(conversation.participantUsername)}
                      size="sm"
                      online={onlineUsers.has(conversation.participantUsername)}
                    />
                    <div className="member-info">
                      <div className="member-name-line">
                        <strong>{conversation.participantUsername}</strong>
                      </div>
                      <small className={isPeerOnline ? 'status-online-text' : ''}>
                        {isPeerOnline ? 'Đang hoạt động' : 'Thành viên'}
                      </small>
                    </div>
                  </div>
                )}
              </>
            ) : (
              groupMembers.map((member) => {
                const isMe = member.username === currentUser?.username;
                const isOwner = member.username === conversation.ownerUsername;
                const isAdmin = !isOwner && member.role === 'ADMIN';
                const isOnline = onlineUsers.has(member.username);
                const canRemove = canManageGroup && !isOwner && !isMe;

                return (
                  <div key={member.userId} className="member-row">
                    <Avatar
                      initials={getInitials(member.username)}
                      src={isMe ? (userAvatarUrl ?? member.avatarUrl) : member.avatarUrl}
                      alt={member.username}
                      tone={getTone(member.userId)}
                      size="sm"
                      online={isOnline}
                    />
                    <div className="member-info">
                      <div className="member-name-line">
                        <strong>{member.username}</strong>
                        {isOwner && (
                          <span className="role-pill owner">
                            <Crown size={11} aria-hidden="true" />
                            Chủ nhóm
                          </span>
                        )}
                        {isAdmin && (
                          <span className="role-pill admin">
                            <Shield size={11} aria-hidden="true" />
                            Admin
                          </span>
                        )}
                        {isMe && <span className="role-pill self">Bạn</span>}
                      </div>
                      <small className={isOnline ? 'status-online-text' : ''}>
                        {isOnline ? 'Đang hoạt động' : 'Thành viên'}
                      </small>
                    </div>
                    {canRemove && (
                      <button
                        type="button"
                        className="icon-btn danger member-remove-btn"
                        onClick={() => onRequestRemoveMember(member)}
                        title={`Xóa ${member.username} khỏi nhóm`}
                        aria-label={`Xóa ${member.username} khỏi nhóm`}
                      >
                        <UserMinus size={15} />
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {(canLeaveGroup || isGroupOwner) && (
          <div className="danger-zone">
            {canLeaveGroup && (
              <button
                type="button"
                className="secondary-btn leave-group-btn"
                onClick={onOpenLeaveGroup}
              >
                <LogOut size={15} />
                <span>Rời nhóm</span>
              </button>
            )}
            {isGroupOwner && (
              <button type="button" className="danger-outline-btn" onClick={onOpenDeleteGroup}>
                <Trash2 size={15} />
                <span>Xóa nhóm trò chuyện</span>
              </button>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
