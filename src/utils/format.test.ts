import { describe, expect, it } from 'vitest';
import type { MessageResponse } from '../types/chat';
import { formatDayLabel, getDateKey, shouldGroupMessages } from './format';

function makeMessage(overrides: Partial<MessageResponse> = {}): MessageResponse {
  return {
    id: 1,
    conversationId: 10,
    senderUsername: 'alice',
    content: 'Hello',
    createdAt: '2026-12-03T10:00:00.000Z',
    editedAt: null,
    ...overrides,
  };
}

describe('format helpers', () => {
  it('formats day labels for today, yesterday, and earlier dates', () => {
    const now = new Date(2026, 11, 3, 15, 0, 0); // 2026-12-03 local
    const todayIso = new Date(2026, 11, 3, 9, 30, 0).toISOString();
    const yesterdayIso = new Date(2026, 11, 2, 18, 0, 0).toISOString();
    const olderSameYearIso = new Date(2026, 10, 15, 12, 0, 0).toISOString();

    expect(formatDayLabel(todayIso, now)).toBe('Hôm nay');
    expect(formatDayLabel(yesterdayIso, now)).toBe('Hôm qua');
    expect(formatDayLabel(olderSameYearIso, now)).toBe('15/11');
  });

  it('produces stable date keys for same-day messages', () => {
    const m1 = new Date(2026, 11, 3, 8, 0, 0).toISOString();
    const m2 = new Date(2026, 11, 3, 23, 59, 0).toISOString();
    const nextDay = new Date(2026, 11, 4, 0, 1, 0).toISOString();

    expect(getDateKey(m1)).toBe(getDateKey(m2));
    expect(getDateKey(m1)).not.toBe(getDateKey(nextDay));
  });

  it('groups consecutive messages from the same sender within 5 minutes', () => {
    const first = makeMessage({ id: 1, createdAt: '2026-12-03T10:00:00.000Z' });
    const withinWindow = makeMessage({ id: 2, createdAt: '2026-12-03T10:04:30.000Z' });
    const outsideWindow = makeMessage({ id: 3, createdAt: '2026-12-03T10:12:00.000Z' });
    const otherSender = makeMessage({
      id: 4,
      senderUsername: 'bob',
      createdAt: '2026-12-03T10:01:00.000Z',
    });

    expect(shouldGroupMessages(undefined, first)).toBe(false);
    expect(shouldGroupMessages(first, withinWindow)).toBe(true);
    expect(shouldGroupMessages(first, outsideWindow)).toBe(false);
    expect(shouldGroupMessages(first, otherSender)).toBe(false);
  });
});
