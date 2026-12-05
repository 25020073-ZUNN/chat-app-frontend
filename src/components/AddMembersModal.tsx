import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Plus, Search, UserPlus, X } from 'lucide-react';
import { addMembersToGroup } from '../api/chat';
import { useUserSearch } from '../hooks/useUserSearch';
import type { MemberResponse } from '../types/chat';
import { getErrorMessage, getInitials, getTone } from '../utils/format';
import { Avatar } from './Avatar';

interface AddMembersModalProps {
  conversationId: number;
  groupName: string;
  existingMemberUsernames: string[];
  currentUsername: string;
  onClose: () => void;
  onMembersAdded: (updatedMembers: MemberResponse[]) => void;
}

export function AddMembersModal({
  conversationId,
  groupName,
  existingMemberUsernames,
  currentUsername,
  onClose,
  onMembersAdded,
}: AddMembersModalProps) {
  const [memberInput, setMemberInput] = useState('');
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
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

  const excludeUsernames = useMemo(
    () => [currentUsername, ...existingMemberUsernames, ...selectedMembers],
    [currentUsername, existingMemberUsernames, selectedMembers]
  );

  const { results, hasMore, loadingMore, loadMore, reset } = useUserSearch({
    query: memberInput,
    excludeUsernames,
  });

  function handleAddMember(usernameToAdd: string) {
    const trimmed = usernameToAdd.trim();
    if (!trimmed) return;

    const lowerTrimmed = trimmed.toLowerCase();
    if (existingMemberUsernames.some((m) => m.toLowerCase() === lowerTrimmed)) {
      setError(`Người dùng "${trimmed}" đã là thành viên của nhóm.`);
      return;
    }

    if (selectedMembers.some((m) => m.toLowerCase() === lowerTrimmed)) {
      setError(`Người dùng "${trimmed}" đã có trong danh sách chọn.`);
      return;
    }

    setSelectedMembers((prev) => [...prev, trimmed]);
    setMemberInput('');
    reset();
    setShowSuggestions(false);
    setError(null);
  }

  function handleRemoveMember(usernameToRemove: string) {
    setSelectedMembers((prev) =>
      prev.filter((m) => m.toLowerCase() !== usernameToRemove.toLowerCase())
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (selectedMembers.length === 0) {
      setError('Vui lòng chọn ít nhất một thành viên để thêm.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const updatedList = await addMembersToGroup(conversationId, selectedMembers);
      onMembersAdded(updatedList);
      onClose();
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Không thể thêm thành viên vào nhóm.'));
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
        aria-labelledby="add-members-title"
      >
        <div className="modal-head">
          <div className="modal-head-main">
            <span className="modal-icon-badge" aria-hidden="true">
              <UserPlus size={18} />
            </span>
            <h3 id="add-members-title" className="modal-title">
              Thêm thành viên vào "{groupName}"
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

        <p className="modal-desc">Tìm kiếm bạn bè theo username để thêm vào nhóm trò chuyện này.</p>

        {error && (
          <div className="alert-box error" role="alert">
            <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>{error}</span>
          </div>
        )}

        <form className="modal-form" onSubmit={handleSubmit}>
          <div className="form-field">
            <label htmlFor="add-member-input" className="field-label">
              Tìm theo username
            </label>
            <div className="member-input-row">
              <div className="input-icon-wrap member-search-wrap">
                <Search size={16} className="input-leading-icon" aria-hidden="true" />
                <input
                  id="add-member-input"
                  type="text"
                  autoFocus
                  value={memberInput}
                  onChange={(e) => {
                    setMemberInput(e.target.value);
                    setShowSuggestions(true);
                    setError(null);
                  }}
                  onFocus={() => setShowSuggestions(true)}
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

            {showSuggestions && (results.length > 0 || hasMore) && (
              <ul className="suggestions-dropdown" role="listbox" aria-label="Gợi ý người dùng">
                {results.map((user) => (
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
                {hasMore && (
                  <li className="suggestion-load-more" role="none">
                    <button
                      type="button"
                      className="link-btn"
                      onClick={loadMore}
                      disabled={loadingMore}
                    >
                      {loadingMore ? 'Đang tải...' : 'Tải thêm kết quả'}
                    </button>
                  </li>
                )}
              </ul>
            )}
          </div>

          <div className="selected-members-section">
            <span className="members-count-label">
              Thành viên sẽ được thêm ({selectedMembers.length})
            </span>
            {selectedMembers.length === 0 ? (
              <p className="members-empty-hint">Chưa có ai được chọn.</p>
            ) : (
              <div className="member-chips-container">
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
            )}
          </div>

          <div className="modal-actions">
            <button type="button" className="secondary-btn" onClick={onClose} disabled={loading}>
              Hủy
            </button>
            <button
              className="primary-btn"
              type="submit"
              disabled={loading || selectedMembers.length === 0}
            >
              {loading ? 'Đang thêm...' : `Thêm ${selectedMembers.length} thành viên`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
