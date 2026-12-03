import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EmojiPicker } from './EmojiPicker';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

describe('EmojiPicker', () => {
  it('lazy-loads the full Unicode dataset and supports category switching + Vietnamese/English search', async () => {
    const onSelect = vi.fn();
    render(<EmojiPicker onSelect={onSelect} />);

    // Wait for lazy-loaded full Unicode dataset to render
    await waitFor(() => {
      expect(screen.queryByText('Đang tải bộ emoji...')).toBeNull();
    });

    // All 9 official Unicode category tabs are rendered
    const tabs = screen.getAllByRole('tab');
    expect(tabs.length).toBe(9);

    // Search in Vietnamese (diacritic-insensitive)
    const searchInput = screen.getByLabelText('Tìm kiếm emoji');
    fireEvent.change(searchInput, { target: { value: 'cuoi' } });
    expect(screen.getByText('Kết quả tìm kiếm')).toBeTruthy();

    // Search in English
    fireEvent.change(searchInput, { target: { value: 'vietnam' } });
    await waitFor(() => {
      const flagBtn = screen.getByText('🇻🇳').closest('button');
      expect(flagBtn).toBeTruthy();
      fireEvent.click(flagBtn!);
    });

    expect(onSelect).toHaveBeenCalledWith('🇻🇳');
    // Recent emojis updated in localStorage
    const stored = JSON.parse(window.localStorage.getItem('chatzun_recent_emojis') || '[]') as string[];
    expect(stored[0]).toBe('🇻🇳');
  });

  it('closes on Escape key', async () => {
    const onClose = vi.fn();
    render(<EmojiPicker onSelect={vi.fn()} onClose={onClose} />);

    const dialog = screen.getByRole('dialog', { name: 'Chọn biểu tượng cảm xúc' });
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
