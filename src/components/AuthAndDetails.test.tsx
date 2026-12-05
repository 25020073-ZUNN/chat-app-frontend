import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthModal } from './AuthModal';
import { ConfirmDialog } from './ConfirmDialog';
import { DetailsPanel } from './DetailsPanel';

const { mockLogin, mockRegister } = vi.hoisted(() => ({
  mockLogin: vi.fn(),
  mockRegister: vi.fn(),
}));

vi.mock('../api/auth', () => ({
  login: mockLogin,
  register: mockRegister,
}));

describe('AuthModal, DetailsPanel & ConfirmDialog upgrades', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('switches between login and register tabs in AuthModal and submits login', async () => {
    const onSuccess = vi.fn();
    mockLogin.mockResolvedValueOnce({
      success: true,
      token: 'jwt-token-123',
      username: 'zunn',
    });

    render(<AuthModal theme="dark" onToggleTheme={vi.fn()} onSuccess={onSuccess} />);

    expect(screen.getByRole('heading', { name: 'Chào mừng trở lại' })).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Đăng ký' }));
    expect(screen.getByRole('heading', { name: 'Tạo tài khoản mới' })).toBeTruthy();
    expect(screen.getByLabelText('Email')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Đăng nhập' }));
    fireEvent.change(screen.getByLabelText('Tên đăng nhập'), { target: { value: 'zunn' } });
    fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'secret123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith({ username: 'zunn', password: 'secret123' });
    });
    expect(onSuccess).toHaveBeenCalledWith({ token: 'jwt-token-123', username: 'zunn' });
  });

  it('renders group role pills and accurate creation day label in DetailsPanel', () => {
    const todayIso = new Date().toISOString();

    render(
      <DetailsPanel
        conversation={{
          conversationId: 42,
          conversationType: 'GROUP',
          name: 'Frontend Guild',
          participantUsername: null,
          lastMessage: null,
          ownerUsername: 'alice',
          memberCount: 2,
          createdAt: todayIso,
          updatedAt: todayIso,
        }}
        currentUser={{ username: 'alice', token: 'tok' }}
        userInitials="AL"
        groupMembers={[
          { userId: 1, username: 'alice', role: 'ADMIN', joinedAt: todayIso },
          { userId: 2, username: 'bob', role: 'ADMIN', joinedAt: todayIso },
        ]}
        onlineUsers={new Set(['alice', 'bob'])}
        isGroupOwner={true}
        onClose={vi.fn()}
        onOpenAddMember={vi.fn()}
        onRenameGroup={vi.fn()}
        onRequestRemoveMember={vi.fn()}
        onOpenLeaveGroup={vi.fn()}
        onOpenDeleteGroup={vi.fn()}
      />
    );

    expect(screen.getByText('Chủ nhóm')).toBeTruthy();
    expect(screen.getByText('Admin')).toBeTruthy();
    expect(screen.getByText('Bạn')).toBeTruthy();
    expect(screen.getByText('Hôm nay')).toBeTruthy();
  });

  it('renders warning badge and triggers confirm action in ConfirmDialog', () => {
    const onConfirm = vi.fn();
    const { container } = render(
      <ConfirmDialog
        titleId="confirm-test"
        title="Xóa nhóm trò chuyện?"
        description="Thao tác này không thể hoàn tác."
        previewText="Nhóm sẽ bị xóa vĩnh viễn."
        confirmLabel="Xóa nhóm"
        loadingLabel="Đang xóa..."
        loading={false}
        error={null}
        onCancel={vi.fn()}
        onConfirm={onConfirm}
      />
    );

    expect(container.querySelector('.modal-icon-badge.danger')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Xóa nhóm' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
