import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  apiFetch,
  clearAuthSession,
  getStoredToken,
  getStoredUser,
  setAuthSession,
  UNAUTHORIZED_EVENT,
} from './client';

describe('apiFetch', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('attaches Bearer token for non-auth endpoints and skips it for /api/auth/*', async () => {
    setAuthSession('jwt-123', 'alice');
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    await apiFetch('/api/conversations');
    const firstHeaders = fetchMock.mock.calls[0][1].headers as Headers;
    expect(firstHeaders.get('Authorization')).toBe('Bearer jwt-123');

    await apiFetch('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: 'alice', password: 'secret' }),
    });
    const secondHeaders = fetchMock.mock.calls[1][1].headers as Headers;
    expect(secondHeaders.get('Authorization')).toBeNull();
    expect(secondHeaders.get('Content-Type')).toBe('application/json');
  });

  it('clears session and dispatches UNAUTHORIZED_EVENT on 401', async () => {
    setAuthSession('expired-token', 'alice');
    const onUnauthorized = vi.fn();
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ success: false, message: 'Token hết hạn' }), {
          status: 401,
          headers: { 'content-type': 'application/json' },
        })
      )
    );

    await expect(apiFetch('/api/conversations')).rejects.toThrow('Token hết hạn');
    expect(getStoredToken()).toBeNull();
    expect(getStoredUser()).toBeNull();
    expect(onUnauthorized).toHaveBeenCalledTimes(1);

    window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  });

  it('throws friendly Vietnamese network error when fetch rejects', async () => {
    clearAuthSession();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    await expect(apiFetch('/api/conversations')).rejects.toThrow(
      'Không thể kết nối đến máy chủ'
    );
  });
});
