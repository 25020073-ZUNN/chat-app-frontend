import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCheck,
  CheckCircle2,
  Eye,
  EyeOff,
  Image,
  Lock,
  Mail,
  Moon,
  Sun,
  User,
  Users,
  Zap,
} from 'lucide-react';
import { login, register } from '../api/auth';
import type { Theme } from '../hooks/useTheme';
import type { AuthUser } from '../types/auth';
import { getErrorMessage } from '../utils/format';

interface AuthModalProps {
  theme: Theme;
  onToggleTheme: () => void;
  onSuccess: (user: AuthUser) => void;
}

export function AuthModal({ theme, onToggleTheme, onSuccess }: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  function resetForm() {
    setError(null);
    setSuccessMessage(null);
  }

  function switchToLogin(prefillUsername?: string) {
    setMode('login');
    resetForm();
    if (prefillUsername) {
      setUsername(prefillUsername);
    }
    setPassword('');
    setShowPassword(false);
  }

  function switchToRegister() {
    setMode('register');
    resetForm();
    setPassword('');
    setShowPassword(false);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccessMessage(null);

    const trimmedUsername = username.trim();
    const trimmedEmail = email.trim();

    if (!trimmedUsername) {
      setError('Vui lòng nhập tên đăng nhập');
      return;
    }

    if (!password) {
      setError('Vui lòng nhập mật khẩu');
      return;
    }

    if (mode === 'register') {
      if (!trimmedEmail) {
        setError('Vui lòng nhập email');
        return;
      }
      if (password.length < 6) {
        setError('Mật khẩu phải có ít nhất 6 ký tự');
        return;
      }
    }

    setLoading(true);

    try {
      if (mode === 'login') {
        const response = await login({
          username: trimmedUsername,
          password,
        });

        if (response.success && response.token && response.username) {
          onSuccess({
            token: response.token,
            username: response.username,
          });
        } else {
          setError(response.message || 'Đăng nhập không thành công');
        }
      } else {
        const response = await register({
          username: trimmedUsername,
          email: trimmedEmail,
          password,
        });

        if (response.success) {
          switchToLogin(trimmedUsername);
          setSuccessMessage('Đăng ký thành công. Hãy nhập mật khẩu để đăng nhập.');
        } else {
          setError(response.message || 'Đăng ký không thành công');
        }
      }
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Không thể kết nối máy chủ. Vui lòng thử lại.'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-screen">
      <div className="auth-ambient-glow auth-glow-one" aria-hidden="true" />
      <div className="auth-ambient-glow auth-glow-two" aria-hidden="true" />

      <div className="auth-theme-corner">
        <button
          type="button"
          className="auth-theme-pill"
          onClick={onToggleTheme}
          title={theme === 'light' ? 'Chuyển sang giao diện tối' : 'Chuyển sang giao diện sáng'}
          aria-label={
            theme === 'light' ? 'Chuyển sang giao diện tối' : 'Chuyển sang giao diện sáng'
          }
        >
          {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
          <span>{theme === 'light' ? 'Giao diện tối' : 'Giao diện sáng'}</span>
        </button>
      </div>

      <div
        className="auth-shell-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-title"
      >
        <aside className="auth-showcase" aria-hidden="true">
          <div className="auth-showcase-brand">
            <div className="brand-mark auth-showcase-mark">z.</div>
            <div className="auth-showcase-wordmark">CHATZUN</div>
          </div>

          <div className="auth-showcase-copy">
            <span className="auth-showcase-kicker">Không gian trò chuyện hiện đại</span>
            <h3>Nhắn tin tức thời, kết nối mượt mà.</h3>
            <p>
              Trải nghiệm nhắn tin thời gian thực gọn nhẹ, chia sẻ hình ảnh sắc nét và cộng tác nhóm
              liền mạch trên mọi thiết bị.
            </p>
          </div>

          <div className="auth-preview-card">
            <div className="auth-preview-msg incoming">
              <span className="auth-preview-avatar">MN</span>
              <div className="auth-preview-bubble">
                Bản thiết kế giao diện mới đã sẵn sàng chưa cậu? ✨
              </div>
            </div>
            <div className="auth-preview-msg outgoing">
              <div className="auth-preview-bubble mine">
                Mình vừa gửi ảnh chụp màn hình lên nhóm rồi nhé! 🚀
              </div>
              <span className="auth-preview-seen">
                <CheckCheck size={12} />
                Đã xem
              </span>
            </div>
          </div>

          <ul className="auth-feature-list">
            <li>
              <Zap size={15} />
              <span>Đồng bộ WebSocket tức thời</span>
            </li>
            <li>
              <Image size={15} />
              <span>Gửi ảnh &amp; tài liệu tốc độ cao</span>
            </li>
            <li>
              <Users size={15} />
              <span>Quản lý nhóm &amp; trạng thái hoạt động</span>
            </li>
          </ul>
        </aside>

        <div className="auth-form-pane">
          <div className="auth-brand auth-brand-mobile">
            <div className="brand-mark">z.</div>
            <div className="wordmark">
              CHAT<span>ZUN</span>
            </div>
          </div>

          <div className="modal-tabs auth-mode-tabs" role="tablist" aria-label="Chế độ xác thực">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={`modal-tab-btn ${mode === 'login' ? 'active' : ''}`}
              onClick={() => switchToLogin()}
              disabled={loading}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={`modal-tab-btn ${mode === 'register' ? 'active' : ''}`}
              onClick={switchToRegister}
              disabled={loading}
            >
              Đăng ký
            </button>
          </div>

          <div className="auth-heading-block">
            <h2 id="auth-title" className="modal-title">
              {mode === 'login' ? 'Chào mừng trở lại' : 'Tạo tài khoản mới'}
            </h2>
            <p className="modal-desc">
              {mode === 'login'
                ? 'Nhập tên đăng nhập và mật khẩu để tiếp tục cuộc trò chuyện.'
                : 'Chỉ mất vài giây để khởi tạo tài khoản CHATZUN của bạn.'}
            </p>
          </div>

          {error && (
            <div className="alert-box error" role="alert">
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{error}</span>
            </div>
          )}

          {successMessage && (
            <div className="alert-box success" role="status">
              <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{successMessage}</span>
            </div>
          )}

          <form className="modal-form" onSubmit={handleSubmit}>
            <label className="form-field">
              <span className="field-label">Tên đăng nhập</span>
              <div className="input-icon-wrap">
                <User size={16} className="input-leading-icon" aria-hidden="true" />
                <input
                  type="text"
                  autoComplete="username"
                  autoFocus
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="ví dụ: zunn, dung"
                  disabled={loading}
                  required
                />
              </div>
            </label>

            {mode === 'register' && (
              <label className="form-field">
                <span className="field-label">Email</span>
                <div className="input-icon-wrap">
                  <Mail size={16} className="input-leading-icon" aria-hidden="true" />
                  <input
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="tenban@domain.com"
                    disabled={loading}
                    required
                  />
                </div>
              </label>
            )}

            <label className="form-field">
              <span className="field-label">Mật khẩu</span>
              <div className="password-input-wrap has-leading-icon">
                <Lock size={16} className="input-leading-icon" aria-hidden="true" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'register' ? 'Tối thiểu 6 ký tự' : 'Nhập mật khẩu'}
                  disabled={loading}
                  required
                />
                <button
                  type="button"
                  className="password-toggle-btn"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </label>

            <button className="primary-btn auth-submit-btn" type="submit" disabled={loading}>
              <span>
                {loading ? 'Đang xử lý...' : mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}
              </span>
              {!loading && <ArrowRight size={16} aria-hidden="true" />}
            </button>
          </form>

          <div className="auth-switch">
            {mode === 'login' ? (
              <p>
                Chưa có tài khoản?{' '}
                <button
                  type="button"
                  className="link-btn"
                  onClick={switchToRegister}
                  disabled={loading}
                >
                  Đăng ký ngay
                </button>
              </p>
            ) : (
              <p>
                Đã có tài khoản?{' '}
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => switchToLogin()}
                  disabled={loading}
                >
                  Đăng nhập
                </button>
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
