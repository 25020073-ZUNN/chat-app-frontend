import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, MessageSquare, MessageSquarePlus, Plus, Search, Users, X } from 'lucide-react';
import { createDirectConversation, createGroupConversation } from '../api/chat';
import { useUserSearch } from '../hooks/useUserSearch';
import type { ConversationResponse } from '../types/chat';
import { getErrorMessage, getInitials, getTone } from '../utils/format';
import { Avatar } from './Avatar';

interface NewConversationModalProps {
  onClose: () => void;
  onCreated: (conversation: ConversationResponse) => void;
  currentUsername: string;
}

type TabMode = 'direct' | 'group';

export function NewConversationModal({
  onClose,
  onCreated,
  currentUsername,
}: NewConversationModalProps) {
  const [mode, setMode] = useState<TabMode>('direct');

  const [directUsername, setDirectUsername] = useState('');
  const [showDirectSuggestions, setShowDirectSuggestions] = useState(false);

  const [groupName, setGroupName] = useState('');
  const [memberInput, setMemberInput] = useState('');
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [showGroupSuggestions, setShowGroupSuggestions] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !loading) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [loading, onClose]);

  const directExclude = useMemo(() => [currentUsername], [currentUsername]);
  const groupExclude = useMemo(
    () => [currentUsername, ...selectedMembers],
    [currentUsername, selectedMembers]
  );

  const directSearch = useUserSearch({
    query: directUsername,
    excludeUsernames: directExclude,
  });

  const groupSearch = useUserSearch({
    query: memberInput,
    excludeUsernames: groupExclude,
  });

  function handleAddMember(usernameToAdd: string) {
    const trimmed = usernameToAdd.trim();
    if (!trimmed) return;

    if (trimmed.toLowerCase() === currentUsername.toLowerCase()) {
      setError('Bạn là người tạo nhóm, không cần tự thêm chính mình.');
      return;
    }

    if (selectedMembers.some((m) => m.toLowerCase() === trimmed.toLowerCase())) {
      setError(`Người dùng "${trimmed}" đã có trong danh sách.`);
      return;
    }

    setSelectedMembers((prev) => [...prev, trimmed]);
    setMemberInput('');
    groupSearch.reset();
    setShowGroupSuggestions(false);
    setError(null);
  }

  function handleRemoveMember(usernameToRemove: string) {
    setSelectedMembers((prev) =>
      prev.filter((m) => m.toLowerCase() !== usernameToRemove.toLowerCase())
    );
  }

  async function handleDirectSubmit(e: React.FormEvent) {
    e.preventDefault();
    const target = directUsername.trim();

    if (!target) {
      setError('Vui lòng nhập tên người dùng');
      return;
    }

    if (target.toLowerCase() === currentUsername.toLowerCase()) {
      setError('Không thể tạo cuộc trò chuyện với chính bạn');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const conversation = await createDirectConversation(target);
      onCreated(conversation);
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Không thể tạo cuộc trò chuyện cá nhân'));
    } finally {
      setLoading(false);
    }
  }

  async function handleGroupSubmit(e: React.FormEvent) {
    e.preventDefault();
    const name = groupName.trim();

    if (!name) {
      setError('Vui lòng nhập tên nhóm');
      return;
    }

    if (selectedMembers.length === 0) {
      setError('Vui lòng chọn ít nhất một thành viên cho nhóm');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const conversation = await createGroupConversation(name, selectedMembers);
      onCreated(conversation);
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Không thể tạo nhóm trò chuyện'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="modal-overlay"
      onClick={() => {
        if (!loading) onClose();
      }}
    >
      <div
        className="modal-card wide"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-chat-title"
      >
        <div className="modal-head">
          <div className="modal-head-main">
            <span className="modal-icon-badge" aria-hidden="true">
              <MessageSquarePlus size={18} />
            </span>
            <h3 id="new-chat-title" className="modal-title">
              Cuộc trò chuyện mới
            </h3>
          </div>
          <button
            className="icon-btn"
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            disabled={loading}
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'direct'}
            className={`modal-tab-btn ${mode === 'direct' ? 'active' : ''}`}
            onClick={() => {
              setMode('direct');
              setError(null);
            }}
          >
            <MessageSquare size={15} />
            <span>Cá nhân</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'group'}
            className={`modal-tab-btn ${mode === 'group' ? 'active' : ''}`}
            onClick={() => {
              setMode('group');
              setError(null);
            }}
          >
            <Users size={15} />
            <span>Tạo nhóm</span>
          </button>
        </div>

        {error && (
          <div className="alert-box error" role="alert">
            <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>{error}</span>
          </div>
        )}

        {mode === 'direct' && (
          <form className="modal-form" onSubmit={handleDirectSubmit}>
            <p className="modal-desc">
              Tìm theo username để nhắn tin. Nếu đã có hội thoại trước đó, hệ thống sẽ mở lại ngay.
            </p>

            <div className="form-field">
              <label htmlFor="direct-username-input" className="field-label">
                Tên người dùng
              </label>
              <div className="input-icon-wrap">
                <Search size={16} className="input-leading-icon" aria-hidden="true" />
                <input
                  id="direct-username-input"
                  type="text"
                  autoFocus
                  value={directUsername}
                  onChange={(e) => {
                    setDirectUsername(e.target.value);
                    setShowDirectSuggestions(true);
                    setError(null);
                  }}
                  onFocus={() => setShowDirectSuggestions(true)}
                  placeholder="ví dụ: bob, alice, zunn..."
                  disabled={loading}
                  required
                />
              </div>

              {showDirectSuggestions &&
                (directSearch.results.length > 0 || directSearch.hasMore) && (
                  <ul className="suggestions-dropdown" role="listbox" aria-label="Gợi ý người dùng">
                    {directSearch.results.map((user) => (
                      <li key={user.id} role="none">
                        <button
                          type="button"
                          role="option"
                          aria-selected={directUsername === user.username}
                          className="suggestion-option"
                          onClick={() => {
                            setDirectUsername(user.username);
                            setShowDirectSuggestions(false);
                          }}
                        >
                          <Avatar
                            initials={getInitials(user.username)}
                            tone={getTone(user.username)}
                            size="sm"
                          />
                          <span>{user.username}</span>
                        </button>
                      </li>
                    ))}
                    {directSearch.hasMore && (
                      <li className="suggestion-load-more" role="none">
                        <button
                          type="button"
                          className="link-btn"
                          onClick={directSearch.loadMore}
                          disabled={directSearch.loadingMore}
                        >
                          {directSearch.loadingMore ? 'Đang tải...' : 'Tải thêm kết quả'}
                        </button>
                      </li>
                    )}
                  </ul>
                )}
            </div>

            <button
              className="primary-btn"
              type="submit"
              disabled={loading || !directUsername.trim()}
            >
              {loading ? 'Đang kết nối...' : 'Bắt đầu trò chuyện'}
            </button>
          </form>
        )}

        {mode === 'group' && (
          <form className="modal-form" onSubmit={handleGroupSubmit}>
            <p className="modal-desc">
              Đặt tên nhóm và chọn thành viên theo username. Bạn sẽ là chủ nhóm.
            </p>

            <label className="form-field">
              <span className="field-label">Tên nhóm</span>
              <input
                type="text"
                autoFocus
                value={groupName}
                onChange={(e) => {
                  setGroupName(e.target.value);
                  setError(null);
                }}
                placeholder="ví dụ: Nhóm Học Tập, Dev Team..."
                maxLength={100}
                disabled={loading}
                required
              />
            </label>

            <div className="form-field">
              <label htmlFor="group-member-input" className="field-label">
                Thêm thành viên
              </label>
              <div className="member-input-row">
                <div className="input-icon-wrap member-search-wrap">
                  <Search size={16} className="input-leading-icon" aria-hidden="true" />
                  <input
                    id="group-member-input"
                    type="text"
                    value={memberInput}
                    onChange={(e) => {
                      setMemberInput(e.target.value);
                      setShowGroupSuggestions(true);
                      setError(null);
                    }}
                    onFocus={() => setShowGroupSuggestions(true)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddMember(memberInput);
                      }
                    }}
                    placeholder="Nhập username rồi bấm Thêm hoặc Enter..."
                    disabled={loading}
                  />
                </div>
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => handleAddMember(memberInput)}
                  disabled={loading || !memberInput.trim()}
                >
                  <Plus size={15} />
                  <span>Thêm</span>
                </button>
              </div>

              {showGroupSuggestions &&
                (groupSearch.results.length > 0 || groupSearch.hasMore) && (
                  <ul className="suggestions-dropdown" role="listbox" aria-label="Gợi ý thành viên">
                    {groupSearch.results.map((user) => (
                      <li key={user.id} role="none">
                        <button
                          type="button"
                          role="option"
                          aria-selected={false}
                          className="suggestion-option"
                          onClick={() => handleAddMember(user.username)}
                        >
                          <Avatar
                            initials={getInitials(user.username)}
                            tone={getTone(user.username)}
                            size="sm"
                          />
                          <span>{user.username}</span>
                          <span className="suggestion-badge">+ Thêm</span>
                        </button>
                      </li>
                    ))}
                    {groupSearch.hasMore && (
                      <li className="suggestion-load-more" role="none">
                        <button
                          type="button"
                          className="link-btn"
                          onClick={groupSearch.loadMore}
                          disabled={groupSearch.loadingMore}
                        >
                          {groupSearch.loadingMore ? 'Đang tải...' : 'Tải thêm kết quả'}
                        </button>
                      </li>
                    )}
                  </ul>
                )}
            </div>

            <div className="selected-members-section">
              <span className="members-count-label">
                Thành viên đã chọn ({selectedMembers.length})
              </span>
              <div className="member-chips-container">
                <div className="member-chip creator" title="Bạn là người tạo nhóm">
                  <span>{currentUsername} (Bạn)</span>
                </div>
                {selectedMembers.map((member) => (
                  <div key={member} className="member-chip">
                    <span>{member}</span>
                    <button
                      type="button"
                      className="chip-remove-btn"
                      onClick={() => handleRemoveMember(member)}
                      aria-label={`Bỏ chọn ${member}`}
                      disabled={loading}
                    >
                      <X size={13} />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <button
              className="primary-btn"
              type="submit"
              disabled={loading || !groupName.trim() || selectedMembers.length === 0}
            >
              {loading
                ? 'Đang tạo nhóm...'
                : `Tạo nhóm (${selectedMembers.length + 1} thành viên)`}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
