export type ConversationType = 'DIRECT' | 'GROUP';

export interface ConversationResponse {
  conversationId: number;
  conversationType: ConversationType;
  name: string | null;
  participantUsername: string | null;
  lastMessage: string | null;
  createdAt: string;
  updatedAt: string;
  ownerUsername?: string | null;
  memberCount?: number | null;
  lastMessageId?: number | null;
  unreadCount?: number;
  lastReadMessageId?: number | null;
  peerLastReadMessageId?: number | null;
  participantAvatarUrl?: string | null;
}

export interface PresenceEvent {
  username: string;
  online: boolean;
}

export interface ReadReceiptResponse {
  conversationId: number;
  username: string;
  lastReadMessageId: number | null;
  readAt: string;
}

export interface UserProfile {
  id: number;
  username: string;
  email: string;
  displayName: string | null;
  bio: string | null;
  avatarUrl?: string | null;
}

export interface UpdateProfileRequest {
  displayName: string | null;
  bio: string | null;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

export interface RenameConversationRequest {
  name: string;
}

export interface ActionResponse {
  success: boolean;
  message: string;
}

export type MemberRole = 'MEMBER' | 'ADMIN';

export interface MemberResponse {
  userId: number;
  username: string;
  role: MemberRole;
  joinedAt: string;
  avatarUrl?: string | null;
}

export interface UserSearchResult {
  id: number;
  username: string;
  avatarUrl?: string | null;
}

export interface AddMembersRequest {
  usernames: string[];
}

export interface CreateDirectConversationRequest {
  participantUsername: string;
}

export interface CreateGroupConversationRequest {
  name: string;
  memberUsernames: string[];
}

export interface EditMessageRequest {
  content: string;
}

export type AttachmentKind = 'IMAGE' | 'FILE';

export interface AttachmentResponse {
  id: number;
  kind: AttachmentKind;
  originalFilename: string;
  contentType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  url: string;
  downloadUrl: string;
  createdAt: string;
}

export interface ReactionSummary {
  emoji: string;
  count: number;
  usernames: string[];
}

export interface MessageResponse {
  id: number;
  conversationId: number;
  senderUsername: string;
  senderAvatarUrl?: string | null;
  content: string;
  createdAt: string;
  editedAt: string | null;
  attachments?: AttachmentResponse[];
  reactions?: ReactionSummary[];
}

export interface PageResponse<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
  last: boolean;
  first: boolean;
  empty: boolean;
}

export interface SendMessageRequest {
  conversationId: number;
  content: string;
  attachmentIds?: number[];
}

export type WsEventType =
  | 'CONVERSATION_CREATED'
  | 'CONVERSATION_MEMBERS_ADDED'
  | 'CONVERSATION_DELETED'
  | 'CONVERSATION_UPDATED'
  | 'CONVERSATION_MEMBER_REMOVED'
  | 'CONVERSATION_READ'
  | 'TYPING'
  | 'MESSAGE_CREATED'
  | 'MESSAGE_UPDATED'
  | 'MESSAGE_DELETED'
  | 'MESSAGE_REACTION_UPDATED';

export interface WsChatMessageEvent {
  type: WsEventType;
  id?: number | null;
  conversationId: number;
  sender?: string | null;
  senderAvatarUrl?: string | null;
  content?: string | null;
  createdAt?: string | null;
  editedAt?: string | null;
  attachments?: AttachmentResponse[];
  reactions?: ReactionSummary[];
}

export type WsConnectionStatus = 'connected' | 'connecting' | 'disconnected';
