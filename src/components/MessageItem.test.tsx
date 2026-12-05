import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AttachmentResponse, MessageResponse } from '../types/chat';
import { MessageItem } from './MessageItem';

vi.mock('../hooks/useAuthorizedMedia', () => ({
  useAuthorizedMedia: (url: string | null | undefined) => (url ? `blob:mock-${url}` : null),
}));

afterEach(() => {
  cleanup();
});

const sampleImage: AttachmentResponse = {
  id: 10,
  kind: 'IMAGE',
  originalFilename: 'photo.png',
  contentType: 'image/png',
  sizeBytes: 51200,
  width: 1000,
  height: 1400,
  url: '/api/attachments/10',
  downloadUrl: '/api/attachments/10/download',
  createdAt: '2026-12-05T13:30:00Z',
};

function createMessage(overrides: Partial<MessageResponse> = {}): MessageResponse {
  return {
    id: 1,
    conversationId: 100,
    senderUsername: 'tester',
    content: '',
    createdAt: '2026-12-05T13:30:00Z',
    editedAt: null,
    attachments: [sampleImage],
    reactions: [],
    ...overrides,
  };
}

const noopHandlers = {
  onToggleMenu: vi.fn(),
  onStartEdit: vi.fn(),
  onEditDraftChange: vi.fn(),
  onSaveEdit: vi.fn(),
  onCancelEdit: vi.fn(),
  onRequestDelete: vi.fn(),
};

describe('MessageItem UI/UX presentation', () => {
  it('renders frameless image-only bubble with blurred timestamp pill when no caption is present', () => {
    const { container } = render(
      <MessageItem
        message={createMessage({ content: '' })}
        currentUsername="tester"
        isMine={true}
        isGrouped={false}
        userInitials="TE"
        isMenuOpen={false}
        isEditing={false}
        editDraft=""
        editLoading={false}
        editError={null}
        {...noopHandlers}
      />
    );

    const bubble = container.querySelector('.bubble');
    expect(bubble?.classList.contains('has-media')).toBe(true);
    expect(bubble?.classList.contains('image-only')).toBe(true);
    expect(container.querySelector('.msg-image-time-pill')).toBeTruthy();
    expect(container.querySelector('.bubble-caption')).toBeNull();
  });

  it('keeps framed bubble with caption and omits image time pill when caption text is present', () => {
    const { container } = render(
      <MessageItem
        message={createMessage({ content: 'Ảnh chuyến đi Đà Lạt' })}
        currentUsername="tester"
        isMine={true}
        isGrouped={false}
        userInitials="TE"
        isMenuOpen={false}
        isEditing={false}
        editDraft=""
        editLoading={false}
        editError={null}
        {...noopHandlers}
      />
    );

    const bubble = container.querySelector('.bubble');
    expect(bubble?.classList.contains('has-media')).toBe(true);
    expect(bubble?.classList.contains('image-only')).toBe(false);
    expect(container.querySelector('.msg-image-time-pill')).toBeNull();
    expect(screen.getByText('Ảnh chuyến đi Đà Lạt')).toBeTruthy();
  });

  it('renders read receipt with CheckCheck icon when own message is seen', () => {
    const { container } = render(
      <MessageItem
        message={createMessage({ content: 'Xin chào', attachments: [] })}
        currentUsername="tester"
        isMine={true}
        isGrouped={false}
        isSeen={true}
        userInitials="TE"
        isMenuOpen={false}
        isEditing={false}
        editDraft=""
        editLoading={false}
        editError={null}
        {...noopHandlers}
      />
    );

    const receipt = container.querySelector('.read-receipt');
    expect(receipt).toBeTruthy();
    expect(receipt?.querySelector('svg')).toBeTruthy();
    expect(screen.getByText('Đã xem')).toBeTruthy();
  });
});
