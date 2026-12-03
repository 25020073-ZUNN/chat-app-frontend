import { describe, expect, it } from 'vitest';
import type { ConversationResponse } from '../types/chat';
import {
  applyConversationRead,
  applyConversationRenamed,
  applyMessageActivity,
  applyMessageEdited,
  clearConversationUnread,
  isLatestMessage,
  removeConversationById,
} from './conversationState';

function makeConv(overrides: Partial<ConversationResponse>): ConversationResponse {
  return {
    conversationId: 1,
    conversationType: 'DIRECT',
    name: null,
    participantUsername: 'bob',
    lastMessage: 'hello',
    lastMessageId: 10,
    createdAt: '2026-01-01T10:00:00Z',
    updatedAt: '2026-01-01T10:05:00Z',
    ...overrides,
  };
}

describe('conversationState', () => {
  it('applyMessageActivity updates preview and reorders to top when newer', () => {
    const list = [
      makeConv({ conversationId: 1, updatedAt: '2026-01-01T10:10:00Z', lastMessageId: 10 }),
      makeConv({ conversationId: 2, updatedAt: '2026-01-01T10:00:00Z', lastMessageId: 5 }),
    ];

    const result = applyMessageActivity(list, 2, 11, 'tin mới', '2026-01-01T10:15:00Z');
    expect(result.found).toBe(true);
    expect(result.list[0].conversationId).toBe(2);
    expect(result.list[0].lastMessage).toBe('tin mới');
    expect(result.list[0].lastMessageId).toBe(11);
  });

  it('applyMessageActivity returns found=false for unknown conversation', () => {
    const list = [makeConv({ conversationId: 1 })];
    const result = applyMessageActivity(list, 99, 20, 'hi', '2026-01-01T10:20:00Z');
    expect(result.found).toBe(false);
    expect(result.list).toBe(list);
  });

  it('applyMessageEdited updates sidebar preview ONLY when editing the latest message', () => {
    const list = [makeConv({ conversationId: 1, lastMessage: 'latest', lastMessageId: 10 })];

    // Editing an older message must NOT overwrite sidebar preview
    const afterOldEdit = applyMessageEdited(list, 1, 7, 'old edited');
    expect(afterOldEdit[0].lastMessage).toBe('latest');

    // Editing the latest message MUST update sidebar preview
    const afterLatestEdit = applyMessageEdited(list, 1, 10, 'latest edited');
    expect(afterLatestEdit[0].lastMessage).toBe('latest edited');
  });

  it('isLatestMessage detects whether deleted message is the sidebar preview', () => {
    const list = [makeConv({ conversationId: 1, lastMessageId: 10 })];
    expect(isLatestMessage(list, 1, 10)).toBe(true);
    expect(isLatestMessage(list, 1, 9)).toBe(false);
  });

  it('removeConversationById drops deleted conversation', () => {
    const list = [makeConv({ conversationId: 1 }), makeConv({ conversationId: 2 })];
    expect(removeConversationById(list, 1).map((c) => c.conversationId)).toEqual([2]);
  });

  it('applyMessageActivity increments unreadCount when incrementUnread is true', () => {
    const list = [makeConv({ conversationId: 1, unreadCount: 2, updatedAt: '2026-01-01T10:00:00Z' })];
    const res1 = applyMessageActivity(list, 1, 12, 'new msg', '2026-01-01T10:05:00Z', {
      incrementUnread: true,
    });
    expect(res1.list[0].unreadCount).toBe(3);

    const res2 = applyMessageActivity(res1.list, 1, 13, 'active msg', '2026-01-01T10:06:00Z');
    expect(res2.list[0].unreadCount).toBe(3);
  });

  it('clearConversationUnread resets unreadCount to 0 and sets lastReadMessageId', () => {
    const list = [makeConv({ conversationId: 1, unreadCount: 4, lastMessageId: 20 })];
    const cleared = clearConversationUnread(list, 1);
    expect(cleared[0].unreadCount).toBe(0);
    expect(cleared[0].lastReadMessageId).toBe(20);
  });

  it('applyConversationRead updates peerLastReadMessageId forward-only and clears own unread', () => {
    const list = [
      makeConv({ conversationId: 1, unreadCount: 3, peerLastReadMessageId: 10, lastReadMessageId: 5 }),
    ];

    // Peer read moves forward
    const afterPeerForward = applyConversationRead(list, 1, 'bob', 'alice', 15);
    expect(afterPeerForward[0].peerLastReadMessageId).toBe(15);

    // Peer read does NOT move backward
    const afterPeerBackward = applyConversationRead(afterPeerForward, 1, 'bob', 'alice', 12);
    expect(afterPeerBackward[0].peerLastReadMessageId).toBe(15);

    // Own read clears unreadCount and updates lastReadMessageId
    const afterOwnRead = applyConversationRead(afterPeerBackward, 1, 'alice', 'alice', 18);
    expect(afterOwnRead[0].unreadCount).toBe(0);
    expect(afterOwnRead[0].lastReadMessageId).toBe(18);
  });

  it('applyConversationRenamed updates matching group name only', () => {
    const list = [
      makeConv({ conversationId: 1, conversationType: 'GROUP', name: 'Old Name' }),
      makeConv({ conversationId: 2, conversationType: 'GROUP', name: 'Other Group' }),
    ];
    const renamed = applyConversationRenamed(list, 1, 'New Name');
    expect(renamed[0].name).toBe('New Name');
    expect(renamed[1].name).toBe('Other Group');
  });
});
