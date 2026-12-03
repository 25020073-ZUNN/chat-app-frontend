import type {
  ActionResponse,
  AddMembersRequest,
  ChangePasswordRequest,
  ConversationResponse,
  CreateDirectConversationRequest,
  CreateGroupConversationRequest,
  EditMessageRequest,
  MemberResponse,
  MessageResponse,
  PageResponse,
  ReactionSummary,
  ReadReceiptResponse,
  RenameConversationRequest,
  SendMessageRequest,
  UpdateProfileRequest,
  UserProfile,
  UserSearchResult,
} from '../types/chat';
import { apiFetch } from './client';

export async function getConversations(): Promise<ConversationResponse[]> {
  return apiFetch<ConversationResponse[]>('/api/conversations');
}

export async function createDirectConversation(
  participantUsername: string
): Promise<ConversationResponse> {
  const body: CreateDirectConversationRequest = {
    participantUsername: participantUsername.trim(),
  };
  return apiFetch<ConversationResponse>('/api/conversations/direct', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function createGroupConversation(
  name: string,
  memberUsernames: string[]
): Promise<ConversationResponse> {
  const body: CreateGroupConversationRequest = {
    name: name.trim(),
    memberUsernames: memberUsernames.map((u) => u.trim()).filter(Boolean),
  };
  return apiFetch<ConversationResponse>('/api/conversations/group', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function searchUsers(
  query: string,
  page = 0,
  size = 20
): Promise<PageResponse<UserSearchResult>> {
  const encoded = encodeURIComponent(query.trim());
  return apiFetch<PageResponse<UserSearchResult>>(
    `/api/users/search?query=${encoded}&page=${page}&size=${size}`
  );
}

export async function getConversationMessages(
  conversationId: number,
  page = 0,
  size = 50
): Promise<PageResponse<MessageResponse>> {
  return apiFetch<PageResponse<MessageResponse>>(
    `/api/messages/conversation/${conversationId}?page=${page}&size=${size}`
  );
}

export async function sendMessage(
  conversationId: number,
  content: string,
  attachmentIds?: number[]
): Promise<MessageResponse> {
  const body: SendMessageRequest = {
    conversationId,
    content: content.trim(),
    ...(attachmentIds && attachmentIds.length > 0 ? { attachmentIds } : {}),
  };
  return apiFetch<MessageResponse>('/api/messages', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function editMessage(
  messageId: number,
  content: string
): Promise<MessageResponse> {
  const body: EditMessageRequest = {
    content: content.trim(),
  };
  return apiFetch<MessageResponse>(`/api/messages/${messageId}`, {
    method: 'PUT',
    body: JSON.stringify(body),
  });
}

export async function deleteMessage(messageId: number): Promise<void> {
  return apiFetch<void>(`/api/messages/${messageId}`, {
    method: 'DELETE',
  });
}

export async function toggleMessageReaction(
  messageId: number,
  emoji: string
): Promise<ReactionSummary[]> {
  return apiFetch<ReactionSummary[]>(`/api/messages/${messageId}/reactions`, {
    method: 'PUT',
    body: JSON.stringify({ emoji }),
  });
}

export async function removeMessageReaction(messageId: number): Promise<ReactionSummary[]> {
  return apiFetch<ReactionSummary[]>(`/api/messages/${messageId}/reactions`, {
    method: 'DELETE',
  });
}

export async function getGroupMembers(conversationId: number): Promise<MemberResponse[]> {
  return apiFetch<MemberResponse[]>(`/api/conversations/${conversationId}/members`);
}

export async function addMembersToGroup(
  conversationId: number,
  usernames: string[]
): Promise<MemberResponse[]> {
  const body: AddMembersRequest = {
    usernames: usernames.map((u) => u.trim()).filter(Boolean),
  };
  return apiFetch<MemberResponse[]>(`/api/conversations/${conversationId}/members`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function deleteGroupConversation(conversationId: number): Promise<void> {
  return apiFetch<void>(`/api/conversations/${conversationId}`, {
    method: 'DELETE',
  });
}

export async function markConversationRead(
  conversationId: number,
  lastReadMessageId?: number | null
): Promise<ReadReceiptResponse> {
  return apiFetch<ReadReceiptResponse>(`/api/conversations/${conversationId}/read`, {
    method: 'POST',
    body: JSON.stringify({ lastReadMessageId: lastReadMessageId ?? null }),
  });
}

export async function getOnlineUsers(): Promise<string[]> {
  return apiFetch<string[]>('/api/users/online');
}

export async function searchConversationMessages(
  conversationId: number,
  query: string,
  page = 0,
  size = 20
): Promise<PageResponse<MessageResponse>> {
  const encoded = encodeURIComponent(query.trim());
  return apiFetch<PageResponse<MessageResponse>>(
    `/api/messages/conversation/${conversationId}/search?query=${encoded}&page=${page}&size=${size}`
  );
}

export async function renameGroupConversation(
  conversationId: number,
  name: string
): Promise<ConversationResponse> {
  const body: RenameConversationRequest = { name: name.trim() };
  return apiFetch<ConversationResponse>(`/api/conversations/${conversationId}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export async function leaveGroupConversation(conversationId: number): Promise<ActionResponse> {
  return apiFetch<ActionResponse>(`/api/conversations/${conversationId}/members/me`, {
    method: 'DELETE',
  });
}

export async function removeGroupMember(
  conversationId: number,
  userId: number
): Promise<ActionResponse> {
  return apiFetch<ActionResponse>(`/api/conversations/${conversationId}/members/${userId}`, {
    method: 'DELETE',
  });
}

export async function getCurrentUserProfile(): Promise<UserProfile> {
  return apiFetch<UserProfile>('/api/users/me');
}

export async function updateCurrentUserProfile(
  displayName: string | null,
  bio: string | null
): Promise<UserProfile> {
  const body: UpdateProfileRequest = {
    displayName: displayName && displayName.trim() ? displayName.trim() : null,
    bio: bio && bio.trim() ? bio.trim() : null,
  };
  return apiFetch<UserProfile>('/api/users/me', {
    method: 'PUT',
    body: JSON.stringify(body),
  });
}

export async function changeCurrentUserPassword(
  currentPassword: string,
  newPassword: string
): Promise<ActionResponse> {
  const body: ChangePasswordRequest = { currentPassword, newPassword };
  return apiFetch<ActionResponse>('/api/users/me/password', {
    method: 'PUT',
    body: JSON.stringify(body),
  });
}

