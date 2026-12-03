import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProfileModal } from './ProfileModal';

const {
  mockGetCurrentUserProfile,
  mockUpdateCurrentUserProfile,
  mockChangeCurrentUserPassword,
  mockDeleteUserAvatar,
} = vi.hoisted(() => ({
  mockGetCurrentUserProfile: vi.fn(),
  mockUpdateCurrentUserProfile: vi.fn(),
  mockChangeCurrentUserPassword: vi.fn(),
  mockDeleteUserAvatar: vi.fn(),
}));

vi.mock('../api/chat', () => ({
  getCurrentUserProfile: mockGetCurrentUserProfile,
  updateCurrentUserProfile: mockUpdateCurrentUserProfile,
  changeCurrentUserPassword: mockChangeCurrentUserPassword,
}));

vi.mock('../api/media', () => ({
  uploadUserAvatar: vi.fn(),
  deleteUserAvatar: mockDeleteUserAvatar,
  fetchAuthorizedBlobUrl: vi.fn().mockResolvedValue(null),
  getCachedMediaUrl: vi.fn().mockReturnValue(null),
}));

describe('ProfileModal', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetCurrentUserProfile.mockResolvedValue({
      id: 1,
      username: 'alice',
      email: 'alice@example.com',
      displayName: 'Alice',
      bio: 'Hello world',
    });
  });

  it('loads current user profile and submits profile update', async () => {
    mockUpdateCurrentUserProfile.mockResolvedValue({
      id: 1,
      username: 'alice',
      email: 'alice@example.com',
      displayName: 'Alice Updated',
      bio: 'New bio',
    });

    render(
      <ProfileModal
        currentUsername="alice"
        theme="light"
        onToggleTheme={vi.fn()}
        onClose={vi.fn()}
      />
    );

    const displayNameInput = (await screen.findByLabelText('Tên hiển thị')) as HTMLInputElement;
    const bioInput = screen.getByLabelText('Giới thiệu') as HTMLTextAreaElement;
    expect(displayNameInput.value).toBe('Alice');
    expect(bioInput.value).toBe('Hello world');

    fireEvent.change(displayNameInput, { target: { value: 'Alice Updated' } });
    fireEvent.change(bioInput, { target: { value: 'New bio' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));

    await waitFor(() => {
      expect(mockUpdateCurrentUserProfile).toHaveBeenCalledWith('Alice Updated', 'New bio');
    });
    expect(await screen.findByText('Đã cập nhật hồ sơ thành công.')).toBeTruthy();
  });

  it('validates password mismatch, submits password change, and toggles theme', async () => {
    const onToggleTheme = vi.fn();
    mockChangeCurrentUserPassword.mockResolvedValue({ message: 'Đổi mật khẩu thành công.' });

    render(
      <ProfileModal
        currentUsername="alice"
        theme="light"
        onToggleTheme={onToggleTheme}
        onClose={vi.fn()}
      />
    );

    await screen.findByLabelText('Tên hiển thị');
    fireEvent.click(screen.getByRole('tab', { name: /Bảo mật/i }));

    // Toggle theme from light -> dark
    fireEvent.click(screen.getByRole('button', { name: /Tối/i }));
    expect(onToggleTheme).toHaveBeenCalledTimes(1);

    // Mismatched confirm password shows validation error without calling API
    fireEvent.change(screen.getByLabelText('Mật khẩu hiện tại'), { target: { value: 'oldpass123' } });
    fireEvent.change(screen.getByLabelText('Mật khẩu mới'), { target: { value: 'newpass123' } });
    fireEvent.change(screen.getByLabelText('Xác nhận mật khẩu mới'), {
      target: { value: 'different123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Đổi mật khẩu' }));

    expect(await screen.findByText('Xác nhận mật khẩu mới không khớp.')).toBeTruthy();
    expect(mockChangeCurrentUserPassword).not.toHaveBeenCalled();

    // Matching confirm password submits and clears fields
    fireEvent.change(screen.getByLabelText('Xác nhận mật khẩu mới'), {
      target: { value: 'newpass123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Đổi mật khẩu' }));

    await waitFor(() => {
      expect(mockChangeCurrentUserPassword).toHaveBeenCalledWith('oldpass123', 'newpass123');
    });
    expect(await screen.findByText('Đổi mật khẩu thành công.')).toBeTruthy();
  });

  it('removes existing avatar and notifies parent', async () => {
    const onAvatarChange = vi.fn();
    mockGetCurrentUserProfile.mockResolvedValueOnce({
      id: 1,
      username: 'alice',
      email: 'alice@example.com',
      displayName: 'Alice',
      bio: 'Hello',
      avatarUrl: '/api/users/alice/avatar?v=1',
    });
    mockDeleteUserAvatar.mockResolvedValueOnce({
      id: 1,
      username: 'alice',
      email: 'alice@example.com',
      displayName: 'Alice',
      bio: 'Hello',
      avatarUrl: null,
    });

    render(
      <ProfileModal
        currentUsername="alice"
        theme="light"
        onToggleTheme={vi.fn()}
        onAvatarChange={onAvatarChange}
        onClose={vi.fn()}
      />
    );

    const removeBtn = await screen.findByRole('button', { name: 'Xóa ảnh đại diện' });
    fireEvent.click(removeBtn);

    await waitFor(() => {
      expect(mockDeleteUserAvatar).toHaveBeenCalledTimes(1);
    });
    expect(onAvatarChange).toHaveBeenCalledWith(null);
    expect(await screen.findByText('Đã xóa ảnh đại diện.')).toBeTruthy();
  });
});
