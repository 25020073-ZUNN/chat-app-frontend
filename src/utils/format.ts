import type { ConversationResponse, MessageResponse } from '../types/chat';

export const TONES = ['sage', 'coral', 'teal', 'blue', 'gold'] as const;
export type AvatarTone = (typeof TONES)[number];

export function getTone(id: number | string): AvatarTone {
  if (typeof id === 'number') {
    return TONES[Math.abs(id) % TONES.length];
  }
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash << 5) - hash + id.charCodeAt(i);
  }
  return TONES[Math.abs(hash) % TONES.length];
}

export function getInitials(name?: string | null): string {
  if (!name) return '??';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function formatTime(isoString?: string | null): string {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  if (isToday) {
    return date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  }
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}`;
}

export function formatClockTime(isoString?: string | null): string {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}

export function getDateKey(isoString?: string | null): string {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;
}

export function formatDayLabel(isoString?: string | null, nowDate: Date = new Date()): string {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';

  const startOfToday = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate());
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round((startOfToday.getTime() - startOfDate.getTime()) / 86_400_000);

  if (diffDays === 0) return 'Hôm nay';
  if (diffDays === 1) return 'Hôm qua';

  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const sameYear = date.getFullYear() === nowDate.getFullYear();
  return sameYear ? `${dd}/${mm}` : `${dd}/${mm}/${date.getFullYear()}`;
}

const GROUP_WINDOW_MS = 5 * 60 * 1000;

export function shouldGroupMessages(
  prev: MessageResponse | undefined,
  current: MessageResponse
): boolean {
  if (!prev) return false;
  if (prev.senderUsername !== current.senderUsername) return false;
  if (getDateKey(prev.createdAt) !== getDateKey(current.createdAt)) return false;

  const prevTime = new Date(prev.createdAt).getTime();
  const currTime = new Date(current.createdAt).getTime();
  if (Number.isNaN(prevTime) || Number.isNaN(currTime)) return false;

  return Math.abs(currTime - prevTime) <= GROUP_WINDOW_MS;
}

export function getConversationDisplayName(conversation: ConversationResponse | null): string {
  if (!conversation) return '';
  if (conversation.conversationType === 'DIRECT') {
    return conversation.participantUsername || 'Người dùng';
  }
  return conversation.name || 'Nhóm chat';
}

export function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}
