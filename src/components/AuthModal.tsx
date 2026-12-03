import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Eye, EyeOff, Moon, Sun } from 'lucide-react';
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
      <div className="auth-theme-corner">
        <button
          type="button"
          className="icon-btn"
          onClick={onToggleTheme}
          title={theme === 'light' ? 'Chuyển sang giao diện tối' : 'Chuyển sang giao diện sáng'}
          aria-label={
            theme === 'light' ? 'Chuyển sang giao diện tối' : 'Chuyển sang giao diện sáng'
          }
        >
          {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
        </button>
      </div>

      <div className="modal-card" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <div className="auth-brand">
          <div className="brand-mark">z.</div>
          <div className="wordmark">
            CHAT<span>ZUN</span>
          </div>
        </div>

        <div>
          <h2 id="auth-title" className="modal-title">
            {mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}
          </h2>
          <p className="modal-desc" style={{ marginTop: 4 }}>
            {mode === 'login'
              ? 'Nhập tên đăng nhập và mật khẩu để tiếp tục trò chuyện.'
              : 'Điền thông tin bên dưới để tạo tài khoản mới.'}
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
          </label>

          {mode === 'register' && (
            <label className="form-field">
              <span className="field-label">Email</span>
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tenban@domain.com"
                disabled={loading}
                required
              />
            </label>
          )}

          <label className="form-field">
            <span className="field-label">Mật khẩu</span>
            <div className="password-input-wrap">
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

          <button className="primary-btn" type="submit" disabled={loading}>
            {loading ? 'Đang xử lý...' : mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}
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
                Đăng ký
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
  );
}
