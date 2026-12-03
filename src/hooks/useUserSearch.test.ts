import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as chatApi from '../api/chat';
import { useUserSearch } from './useUserSearch';

describe('useUserSearch', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('debounces search, filters excluded usernames, and supports loadMore pagination', async () => {
    const searchSpy = vi
      .spyOn(chatApi, 'searchUsers')
      .mockResolvedValueOnce({
        content: [
          { id: 1, username: 'alice' },
          { id: 2, username: 'bob' },
        ],
        totalElements: 3,
        totalPages: 2,
        size: 2,
        number: 0,
        first: true,
        last: false,
        empty: false,
      })
      .mockResolvedValueOnce({
        content: [{ id: 3, username: 'charlie' }],
        totalElements: 3,
        totalPages: 2,
        size: 2,
        number: 1,
        first: false,
        last: true,
        empty: false,
      });

    const { result } = renderHook(() =>
      useUserSearch({ query: 'a', excludeUsernames: ['alice'], debounceMs: 200 })
    );

    expect(searchSpy).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });

    expect(searchSpy).toHaveBeenCalledWith('a', 0);
    expect(result.current.results).toEqual([{ id: 2, username: 'bob' }]);
    expect(result.current.hasMore).toBe(true);

    await act(async () => {
      await result.current.loadMore();
    });

    expect(searchSpy).toHaveBeenCalledWith('a', 1);
    expect(result.current.results).toEqual([
      { id: 2, username: 'bob' },
      { id: 3, username: 'charlie' },
    ]);
    expect(result.current.hasMore).toBe(false);
  });

  it('clears results immediately when query becomes empty', async () => {
    vi.spyOn(chatApi, 'searchUsers').mockResolvedValue({
      content: [{ id: 2, username: 'bob' }],
      totalElements: 1,
      totalPages: 1,
      size: 20,
      number: 0,
      first: true,
      last: true,
      empty: false,
    });

    const { result, rerender } = renderHook(
      ({ q }) => useUserSearch({ query: q, debounceMs: 100 }),
      { initialProps: { q: 'bob' } }
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(result.current.results).toHaveLength(1);

    rerender({ q: '   ' });
    expect(result.current.results).toEqual([]);
    expect(result.current.hasMore).toBe(false);
  });
});
