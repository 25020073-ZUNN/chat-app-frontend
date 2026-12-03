import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Moon,
  Sun,
  User,
  X,
} from 'lucide-react';
import {
  changeCurrentUserPassword,
  getCurrentUserProfile,
  updateCurrentUserProfile,
} from '../api/chat';
import type { Theme } from '../hooks/useTheme';
import type { UserProfile } from '../types/chat';
import { getErrorMessage, getInitials } from '../utils/format';
import { Avatar } from './Avatar';

interface ProfileModalProps {
  currentUsername: string;
  theme: Theme;
  onToggleTheme: () => void;
  onClose: () => void;
}

type ProfileTab = 'profile' | 'security';

export function ProfileModal({
  currentUsername,
  theme,
  onToggleTheme,
  onClose,
}: ProfileModalProps) {
  const [activeTab, setActiveTab] = useState<ProfileTab>('profile');
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [profileLoadError, setProfileLoadError] = useState<string | null>(null);

  // Profile form state
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);

  // Password form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  const isBusy = savingProfile || savingPassword;

  useEffect(() => {
    let cancelled = false;

    void getCurrentUserProfile()
      .then((data) => {
        if (cancelled) return;
        setProfile(data);
        setDisplayName(data.displayName ?? '');
        setBio(data.bio ?? '');
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setProfileLoadError(getErrorMessage(err, 'Không thể tải thông tin hồ sơ'));
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingProfile(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !isBusy) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isBusy, onClose]);

  async function handleSaveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingProfile) return;

    setSavingProfile(true);
    setProfileError(null);
    setProfileSuccess(null);
    try {
      const updated = await updateCurrentUserProfile(displayName, bio);
      setProfile(updated);
      setDisplayName(updated.displayName ?? '');
      setBio(updated.bio ?? '');
      setProfileSuccess('Đã cập nhật hồ sơ thành công.');
    } catch (err: unknown) {
      setProfileError(getErrorMessage(err, 'Không thể cập nhật hồ sơ'));
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingPassword) return;

    setPasswordError(null);
    setPasswordSuccess(null);

    if (!currentPassword) {
      setPasswordError('Vui lòng nhập mật khẩu hiện tại.');
      return;
    }
    if (newPassword.length < 6) {
      setPasswordError('Mật khẩu mới phải có ít nhất 6 ký tự.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Xác nhận mật khẩu mới không khớp.');
      return;
    }

    setSavingPassword(true);
    try {
      const res = await changeCurrentUserPassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordSuccess(res.message || 'Đổi mật khẩu thành công.');
    } catch (err: unknown) {
      setPasswordError(getErrorMessage(err, 'Không thể đổi mật khẩu'));
    } finally {
      setSavingPassword(false);
    }
  }

  const avatarName = displayName.trim() || profile?.username || currentUsername;

  return (
    <div
      className="modal-overlay"
      onClick={() => {
        if (!isBusy) onClose();
      }}
    >
      <div
        className="modal-card wide"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-modal-title"
      >
        <div className="details-head">
          <h3 id="profile-modal-title" className="modal-title">
            Hồ sơ &amp; Cài đặt
          </h3>
          <button
            className="icon-btn"
            type="button"
            onClick={onClose}
            disabled={isBusy}
            aria-label="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-tabs" role="tablist" aria-label="Mục cài đặt">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'profile'}
            className={`modal-tab-btn ${activeTab === 'profile' ? 'active' : ''}`}
            onClick={() => setActiveTab('profile')}
          >
            <User size={15} />
            <span>Hồ sơ</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'security'}
            className={`modal-tab-btn ${activeTab === 'security' ? 'active' : ''}`}
            onClick={() => setActiveTab('security')}
          >
            <Lock size={15} />
            <span>Bảo mật &amp; Giao diện</span>
          </button>
        </div>

        {activeTab === 'profile' ? (
          loadingProfile ? (
            <div className="state-notice" aria-busy="true">
              Đang tải thông tin hồ sơ...
            </div>
          ) : profileLoadError ? (
            <div className="alert-box error" role="alert">
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{profileLoadError}</span>
            </div>
          ) : (
            <form className="modal-form" onSubmit={(e) => void handleSaveProfile(e)}>
              <div className="profile-modal-header">
                <Avatar initials={getInitials(avatarName)} tone="teal" size="lg" />
                <div className="profile-modal-identity">
                  <strong>{profile?.username ?? currentUsername}</strong>
                  <span>{profile?.email ?? ''}</span>
                </div>
              </div>

              {profileError && (
                <div className="alert-box error" role="alert">
                  <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>{profileError}</span>
                </div>
              )}

              {profileSuccess && (
                <div className="alert-box success" role="status">
                  <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>{profileSuccess}</span>
                </div>
              )}

              <div className="form-field">
                <label className="field-label" htmlFor="profile-username">
                  Tên đăng nhập
                </label>
                <input
                  id="profile-username"
                  type="text"
                  value={profile?.username ?? currentUsername}
                  readOnly
                  disabled
                />
              </div>

              <div className="form-field">
                <label className="field-label" htmlFor="profile-email">
                  Email
                </label>
                <input
                  id="profile-email"
                  type="email"
                  value={profile?.email ?? ''}
                  readOnly
                  disabled
                />
              </div>

              <div className="form-field">
                <label className="field-label" htmlFor="profile-display-name">
                  Tên hiển thị
                </label>
                <input
                  id="profile-display-name"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={80}
                  placeholder="Nhập tên hiển thị của bạn..."
                  disabled={savingProfile}
                />
              </div>

              <div className="form-field">
                <label className="field-label" htmlFor="profile-bio">
                  Giới thiệu
                </label>
                <textarea
                  id="profile-bio"
                  className="form-textarea"
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  maxLength={255}
                  placeholder="Viết vài dòng giới thiệu về bạn..."
                  disabled={savingProfile}
                />
                <span className="field-char-count">{bio.length}/255</span>
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={onClose}
                  disabled={savingProfile}
                >
                  Đóng
                </button>
                <button type="submit" className="primary-btn" disabled={savingProfile}>
                  {savingProfile ? 'Đang lưu...' : 'Lưu thay đổi'}
                </button>
              </div>
            </form>
          )
        ) : (
          <div className="modal-form">
            <div className="settings-section">
              <span className="field-label">Giao diện</span>
              <div className="theme-picker-row">
                <button
                  type="button"
                  className={`theme-option-btn ${theme === 'light' ? 'active' : ''}`}
                  onClick={() => {
                    if (theme !== 'light') onToggleTheme();
                  }}
                >
                  <Sun size={16} />
                  <span>Sáng</span>
                </button>
                <button
                  type="button"
                  className={`theme-option-btn ${theme === 'dark' ? 'active' : ''}`}
                  onClick={() => {
                    if (theme !== 'dark') onToggleTheme();
                  }}
                >
                  <Moon size={16} />
                  <span>Tối</span>
                </button>
              </div>
            </div>

            <form className="modal-form settings-divider" onSubmit={(e) => void handleChangePassword(e)}>
              <span className="field-label">Đổi mật khẩu</span>

              {passwordError && (
                <div className="alert-box error" role="alert">
                  <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>{passwordError}</span>
                </div>
              )}

              {passwordSuccess && (
                <div className="alert-box success" role="status">
                  <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>{passwordSuccess}</span>
                </div>
              )}

              <div className="form-field">
                <label className="field-label" htmlFor="current-password">
                  Mật khẩu hiện tại
                </label>
                <div className="password-input-wrap">
                  <input
                    id="current-password"
                    type={showCurrentPw ? 'text' : 'password'}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Nhập mật khẩu hiện tại"
                    autoComplete="current-password"
                    disabled={savingPassword}
                  />
                  <button
                    type="button"
                    className="password-toggle-btn"
                    onClick={() => setShowCurrentPw((v) => !v)}
                    aria-label={showCurrentPw ? 'Ẩn mật khẩu hiện tại' : 'Hiện mật khẩu hiện tại'}
                  >
                    {showCurrentPw ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div className="form-field">
                <label className="field-label" htmlFor="new-password">
                  Mật khẩu mới
                </label>
                <div className="password-input-wrap">
                  <input
                    id="new-password"
                    type={showNewPw ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Ít nhất 6 ký tự"
                    autoComplete="new-password"
                    disabled={savingPassword}
                  />
                  <button
                    type="button"
                    className="password-toggle-btn"
                    onClick={() => setShowNewPw((v) => !v)}
                    aria-label={showNewPw ? 'Ẩn mật khẩu mới' : 'Hiện mật khẩu mới'}
                  >
                    {showNewPw ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div className="form-field">
                <label className="field-label" htmlFor="confirm-password">
                  Xác nhận mật khẩu mới
                </label>
                <input
                  id="confirm-password"
                  type={showNewPw ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Nhập lại mật khẩu mới"
                  autoComplete="new-password"
                  disabled={savingPassword}
                />
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={onClose}
                  disabled={savingPassword}
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  className="primary-btn"
                  disabled={
                    savingPassword || !currentPassword || !newPassword || !confirmPassword
                  }
                >
                  {savingPassword ? 'Đang cập nhật...' : 'Đổi mật khẩu'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
