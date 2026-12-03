import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MessageReactions } from './MessageReactions';

afterEach(() => {
  cleanup();
});

describe('MessageReactions', () => {
  it('renders reaction chips with active state, counts, and toggles on click', () => {
    const onReact = vi.fn();
    render(
      <MessageReactions
        reactions={[
          { emoji: '❤️', count: 2, usernames: ['alice', 'bob'] },
          { emoji: '🔥', count: 1, usernames: ['charlie'] },
        ]}
        currentUsername="alice"
        isMine={false}
        onReact={onReact}
      />
    );

    const heartChip = screen.getByRole('button', { name: /❤️, 2 người, bao gồm bạn/ });
    expect(heartChip.getAttribute('aria-pressed')).toBe('true');
    expect(heartChip.getAttribute('title')).toBe('alice, bob');

    const fireChip = screen.getByRole('button', { name: /🔥, 1 người/ });
    expect(fireChip.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(fireChip);
    expect(onReact).toHaveBeenCalledWith('🔥');
  });

  it('opens quick reaction bar and expands to full emoji picker', async () => {
    const onReact = vi.fn();
    render(
      <MessageReactions
        reactions={[]}
        currentUsername="alice"
        isMine={true}
        onReact={onReact}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Thêm biểu cảm' }));

    // Quick reactions bar is shown with all 6 default quick reactions
    expect(screen.getByRole('button', { name: 'Yêu thích' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Haha' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cháy' })).toBeTruthy();

    // Expand to full emoji picker
    fireEvent.click(screen.getByRole('button', { name: 'Chọn emoji khác' }));
    await waitFor(() => {
      expect(screen.getByLabelText('Tìm kiếm emoji')).toBeTruthy();
    });
  });
});
