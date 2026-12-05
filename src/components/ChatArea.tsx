import React, { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ChevronUp,
  ImagePlus,
  Menu,
  MessageSquare,
  PanelRight,
  Paperclip,
  Plus,
  RotateCw,
  Search,
  Smile,
  Sparkles,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { searchConversationMessages } from '../api/chat';
import { deleteAttachment, uploadAttachment } from '../api/media';
import { wsManager } from '../api/websocket';
import type { AuthUser } from '../types/auth';
import type {
  AttachmentResponse,
  ConversationResponse,
  MessageResponse,
  WsConnectionStatus,
} from '../types/chat';
import {
  formatDayLabel,
  formatTime,
  getConversationDisplayName,
  getDateKey,
  getErrorMessage,
  getInitials,
  getTone,
  shouldGroupMessages,
} from '../utils/format';
import { getFileExtension } from '../utils/fileFormat';
import { Avatar } from './Avatar';
import { EmojiPicker } from './lucian/EmojiPicker';
import { FileDropOverlay } from './lucian/FileDropOverlay';
import { ImageLightbox, type LightboxOriginRect } from './lucian/ImageLightbox';
import { UploadProgressPanel, type PendingFileItem } from './lucian/UploadProgressPanel';
import { MessageItem } from './MessageItem';

const TYPING_THROTTLE_MS = 2000;
const TYPING_IDLE_MS = 3000;
const SEARCH_DEBOUNCE_MS = 300;
const MAX_PENDING_ATTACHMENTS = 10;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const ACCEPTED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const ACCEPTED_FILE_EXTENSIONS = new Set([
  'pdf',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'ppt',
  'pptx',
  'txt',
  'csv',
  'md',
  'json',
  'zip',
]);
const FILE_INPUT_ACCEPT =
  '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.md,.json,.zip';

interface PendingImage {
  localId: string;
  file: File;
  previewUrl: string;
  progress: number;
  status: 'uploading' | 'ready' | 'error';
  attachment?: AttachmentResponse;
  error?: string;
}

interface LightboxState {
  images: AttachmentResponse[];
  index: number;
  originRect: LightboxOriginRect;
}

function renderHighlightedSnippet(text: string, query: string): React.ReactNode {
  const trimmed = query.trim();
  if (!trimmed) return text;
  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const parts = text.split(regex);
  return parts.map((part, idx) =>
    part.toLowerCase() === trimmed.toLowerCase() ? (
      <mark key={idx} className="search-highlight">
        {part}
      </mark>
    ) : (
      <Fragment key={idx}>{part}</Fragment>
    )
  );
}

interface ChatAreaProps {
  currentUser: AuthUser | null;
  userInitials: string;
  userAvatarUrl?: string | null;
  activeConversation: ConversationResponse | null;
  onlineUsers: Set<string>;
  typingUsers: string[];
  wsStatus: WsConnectionStatus;
  detailsOpen: boolean;
  showScrollToBottom: boolean;
  messages: MessageResponse[];
  loadingMessages: boolean;
  loadingOlder: boolean;
  hasMoreMessages: boolean;
  messagesError: string | null;
  sending: boolean;
  sendError: string | null;
  messagesSectionRef: React.RefObject<HTMLElement | null>;
  onMessagesScroll: () => void;
  onJumpToLatest: () => void;
  onToggleSidebar: () => void;
  onToggleDetails: () => void;
  onDismissSendError: () => void;
  onReloadMessages: () => void;
  onLoadOlderMessages: () => void;
  onSendMessage: (content: string, attachmentIds?: number[]) => Promise<boolean>;
  onEditMessage: (messageId: number, content: string) => Promise<MessageResponse>;
  onReactMessage: (messageId: number, emoji: string) => Promise<void>;
  onRequestDeleteMessage: (message: MessageResponse) => void;
  onOpenNewChat: () => void;
}

export function ChatArea({
  currentUser,
  userInitials,
  userAvatarUrl,
  activeConversation,
  onlineUsers,
  typingUsers,
  wsStatus,
  detailsOpen,
  showScrollToBottom,
  messages,
  loadingMessages,
  loadingOlder,
  hasMoreMessages,
  messagesError,
  sending,
  sendError,
  messagesSectionRef,
  onMessagesScroll,
  onJumpToLatest,
  onToggleSidebar,
  onToggleDetails,
  onDismissSendError,
  onReloadMessages,
  onLoadOlderMessages,
  onSendMessage,
  onEditMessage,
  onReactMessage,
  onRequestDeleteMessage,
  onOpenNewChat,
}: ChatAreaProps) {
  const [draft, setDraft] = useState('');
  const [isEmojiPickerOpen, setIsEmojiPickerOpen] = useState(false);
  const [pendingImages, setPendingImages] = useState<PendingImage[]>([]);
  const [pendingFiles, setPendingFiles] = useState<PendingFileItem[]>([]);
  const [isDragOver, setIsDragOver] = useState(false);
  const [mediaSelectError, setMediaSelectError] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);
  const [activeMenuMessageId, setActiveMenuMessageId] = useState<number | null>(null);
  const [editingMessageId, setEditingMessageId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // In-chat search state
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<MessageResponse[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const emojiWrapRef = useRef<HTMLDivElement | null>(null);
  const emojiToggleRef = useRef<HTMLButtonElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingImagesRef = useRef<PendingImage[]>([]);
  const pendingFilesRef = useRef<PendingFileItem[]>([]);
  const dragDepthRef = useRef(0);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const searchVersionRef = useRef(0);
  const lastTypingSentAtRef = useRef(0);
  const isTypingActiveRef = useRef(false);
  const typingIdleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopTyping = useCallback(
    (conversationId?: number) => {
      if (typingIdleTimerRef.current) {
        clearTimeout(typingIdleTimerRef.current);
        typingIdleTimerRef.current = null;
      }
      if (isTypingActiveRef.current) {
        isTypingActiveRef.current = false;
        const targetId = conversationId ?? activeConversation?.conversationId;
        if (targetId != null) {
          wsManager.sendTyping(targetId, false);
        }
      }
    },
    [activeConversation?.conversationId]
  );

  // Stop typing on unmount / room switch
  useEffect(() => {
    const convId = activeConversation?.conversationId;
    return () => {
      if (typingIdleTimerRef.current) {
        clearTimeout(typingIdleTimerRef.current);
        typingIdleTimerRef.current = null;
      }
      if (isTypingActiveRef.current && convId != null) {
        isTypingActiveRef.current = false;
        wsManager.sendTyping(convId, false);
      }
    };
  }, [activeConversation?.conversationId]);

  // Focus search input when opened
  useEffect(() => {
    if (isSearchOpen) {
      searchInputRef.current?.focus();
    }
  }, [isSearchOpen]);

  // Debounced in-chat message search
  useEffect(() => {
    const convId = activeConversation?.conversationId;
    const trimmed = searchQuery.trim();
    if (!isSearchOpen || convId == null || !trimmed) return;

    const version = ++searchVersionRef.current;

    const timer = setTimeout(() => {
      setSearchLoading(true);
      setSearchError(null);
      void searchConversationMessages(convId, trimmed, 0, 20)
        .then((page) => {
          if (version !== searchVersionRef.current) return;
          setSearchResults(page.content);
          setHasSearched(true);
        })
        .catch((err: unknown) => {
          if (version !== searchVersionRef.current) return;
          setSearchError(getErrorMessage(err, 'Không thể tìm kiếm tin nhắn'));
          setHasSearched(true);
        })
        .finally(() => {
          if (version === searchVersionRef.current) {
            setSearchLoading(false);
          }
        });
    }, SEARCH_DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [isSearchOpen, searchQuery, activeConversation?.conversationId]);

  function handleSearchQueryChange(value: string) {
    setSearchQuery(value);
    if (!value.trim()) {
      searchVersionRef.current += 1;
      setSearchResults([]);
      setSearchError(null);
      setSearchLoading(false);
      setHasSearched(false);
    }
  }

  function closeSearch() {
    searchVersionRef.current += 1;
    setIsSearchOpen(false);
    setSearchQuery('');
    setSearchResults([]);
    setSearchError(null);
    setSearchLoading(false);
    setHasSearched(false);
  }

  const latestSeenOwnMessageId = useMemo(() => {
    const peerReadId = activeConversation?.peerLastReadMessageId;
    if (!currentUser || peerReadId == null) return null;
    let latestId: number | null = null;
    for (const msg of messages) {
      if (msg.senderUsername === currentUser.username && msg.id <= peerReadId) {
        latestId = msg.id;
      }
    }
    return latestId;
  }, [activeConversation?.peerLastReadMessageId, currentUser, messages]);

  // Close message dropdown / search on outside click or Escape
  useEffect(() => {
    function handleGlobalClick() {
      setActiveMenuMessageId(null);
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setActiveMenuMessageId(null);
        if (isSearchOpen) {
          setIsSearchOpen(false);
          setSearchQuery('');
        }
      }
    }
    window.addEventListener('click', handleGlobalClick);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('click', handleGlobalClick);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSearchOpen]);

  // Auto-resize composer textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.min(el.scrollHeight, 140);
    el.style.height = `${nextHeight}px`;
    el.style.overflowY = el.scrollHeight > 140 ? 'auto' : 'hidden';
  }, [draft]);

  // Close composer emoji picker on outside pointerdown
  useEffect(() => {
    if (!isEmojiPickerOpen) return;
    function handleOutside(e: PointerEvent) {
      if (emojiWrapRef.current && !emojiWrapRef.current.contains(e.target as Node)) {
        setIsEmojiPickerOpen(false);
      }
    }
    document.addEventListener('pointerdown', handleOutside, true);
    return () => document.removeEventListener('pointerdown', handleOutside, true);
  }, [isEmojiPickerOpen]);

  function handleInsertEmoji(emoji: string) {
    const el = textareaRef.current;
    if (!el) {
      handleDraftChange(draft + emoji);
      return;
    }
    const start = el.selectionStart ?? draft.length;
    const end = el.selectionEnd ?? start;
    const nextValue = draft.slice(0, start) + emoji + draft.slice(end);
    handleDraftChange(nextValue);
    const nextCaret = start + emoji.length;
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(nextCaret, nextCaret);
    });
  }

  function handleStartEdit(msg: MessageResponse) {
    setEditingMessageId(msg.id);
    setEditDraft(msg.content);
    setEditError(null);
    setActiveMenuMessageId(null);
  }

  function handleCancelEdit() {
    setEditingMessageId(null);
    setEditDraft('');
    setEditError(null);
  }

  async function handleSaveEdit(messageId: number) {
    if (editLoading) return;
    const text = editDraft.trim();
    if (!text) {
      setEditError('Nội dung tin nhắn không được để trống');
      return;
    }

    setEditLoading(true);
    setEditError(null);
    try {
      await onEditMessage(messageId, text);
      setEditingMessageId(null);
      setEditDraft('');
    } catch (err: unknown) {
      setEditError(getErrorMessage(err, 'Không thể chỉnh sửa tin nhắn'));
    } finally {
      setEditLoading(false);
    }
  }

  function handleDraftChange(value: string) {
    setDraft(value);
    if (!activeConversation) return;

    const convId = activeConversation.conversationId;
    if (!value.trim()) {
      stopTyping(convId);
      return;
    }

    const now = Date.now();
    if (!isTypingActiveRef.current || now - lastTypingSentAtRef.current >= TYPING_THROTTLE_MS) {
      lastTypingSentAtRef.current = now;
      isTypingActiveRef.current = true;
      wsManager.sendTyping(convId, true);
    }

    if (typingIdleTimerRef.current) {
      clearTimeout(typingIdleTimerRef.current);
    }
    typingIdleTimerRef.current = setTimeout(() => {
      stopTyping(convId);
    }, TYPING_IDLE_MS);
  }

  // Keep refs in sync and revoke preview ObjectURLs on unmount
  useEffect(() => {
    pendingImagesRef.current = pendingImages;
  }, [pendingImages]);

  useEffect(() => {
    pendingFilesRef.current = pendingFiles;
  }, [pendingFiles]);

  useEffect(() => {
    return () => {
      pendingImagesRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    };
  }, []);

  const uploadSinglePendingImage = useCallback(
    (localId: string, file: File, conversationId: number) => {
      void uploadAttachment(conversationId, file, (progress) => {
        setPendingImages((prev) =>
          prev.map((item) =>
            item.localId === localId && item.status === 'uploading'
              ? { ...item, progress }
              : item
          )
        );
      })
        .then((attachment) => {
          setPendingImages((prev) =>
            prev.map((item) =>
              item.localId === localId
                ? { ...item, status: 'ready', progress: 100, attachment, error: undefined }
                : item
            )
          );
        })
        .catch((err: unknown) => {
          const msg = getErrorMessage(err, 'Không thể tải ảnh lên');
          setPendingImages((prev) =>
            prev.map((item) =>
              item.localId === localId
                ? { ...item, status: 'error', error: msg }
                : item
            )
          );
        });
    },
    []
  );

  const uploadSinglePendingFile = useCallback(
    (localId: string, file: File, conversationId: number) => {
      void uploadAttachment(conversationId, file, (progress) => {
        setPendingFiles((prev) =>
          prev.map((item) =>
            item.localId === localId && item.status === 'uploading'
              ? { ...item, progress }
              : item
          )
        );
      })
        .then((attachment) => {
          setPendingFiles((prev) =>
            prev.map((item) =>
              item.localId === localId
                ? { ...item, status: 'ready', progress: 100, attachment, error: undefined }
                : item
            )
          );
        })
        .catch((err: unknown) => {
          const msg = getErrorMessage(err, 'Không thể tải tệp lên');
          setPendingFiles((prev) =>
            prev.map((item) =>
              item.localId === localId
                ? { ...item, status: 'error', error: msg }
                : item
            )
          );
        });
    },
    []
  );

  const enqueueImages = useCallback(
    (files: File[]) => {
      if (!activeConversation || files.length === 0) return;
      setMediaSelectError(null);

      const currentTotal = pendingImagesRef.current.length + pendingFilesRef.current.length;
      const remainingSlots = MAX_PENDING_ATTACHMENTS - currentTotal;
      if (remainingSlots <= 0) {
        setMediaSelectError(
          `Mỗi tin nhắn chỉ được đính kèm tối đa ${MAX_PENDING_ATTACHMENTS} tệp/ảnh.`
        );
        return;
      }

      const accepted: PendingImage[] = [];
      let skippedMsg: string | null = null;

      for (const file of files) {
        if (accepted.length >= remainingSlots) {
          skippedMsg = `Chỉ chọn tối đa ${MAX_PENDING_ATTACHMENTS} tệp/ảnh cho mỗi tin nhắn.`;
          break;
        }
        if (file.type && !ACCEPTED_IMAGE_TYPES.has(file.type)) {
          skippedMsg = 'Chỉ hỗ trợ ảnh định dạng JPEG, PNG, WebP hoặc GIF.';
          continue;
        }
        if (file.size > MAX_IMAGE_BYTES) {
          skippedMsg = 'Mỗi ảnh không được vượt quá 10 MB.';
          continue;
        }
        const localId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        accepted.push({
          localId,
          file,
          previewUrl: URL.createObjectURL(file),
          progress: 0,
          status: 'uploading',
        });
      }

      if (skippedMsg) {
        setMediaSelectError(skippedMsg);
      }
      if (accepted.length === 0) return;

      setPendingImages((prev) => [...prev, ...accepted]);
      const convId = activeConversation.conversationId;
      accepted.forEach((item) => {
        uploadSinglePendingImage(item.localId, item.file, convId);
      });
    },
    [activeConversation, uploadSinglePendingImage]
  );

  const enqueueFiles = useCallback(
    (files: File[]) => {
      if (!activeConversation || files.length === 0) return;
      setMediaSelectError(null);

      const currentTotal = pendingImagesRef.current.length + pendingFilesRef.current.length;
      const remainingSlots = MAX_PENDING_ATTACHMENTS - currentTotal;
      if (remainingSlots <= 0) {
        setMediaSelectError(
          `Mỗi tin nhắn chỉ được đính kèm tối đa ${MAX_PENDING_ATTACHMENTS} tệp/ảnh.`
        );
        return;
      }

      const accepted: PendingFileItem[] = [];
      let skippedMsg: string | null = null;

      for (const file of files) {
        if (accepted.length >= remainingSlots) {
          skippedMsg = `Chỉ chọn tối đa ${MAX_PENDING_ATTACHMENTS} tệp/ảnh cho mỗi tin nhắn.`;
          break;
        }
        const ext = getFileExtension(file.name);
        if (!ext || !ACCEPTED_FILE_EXTENSIONS.has(ext)) {
          skippedMsg =
            'Chỉ hỗ trợ tệp PDF, Office (DOC/XLS/PPT), TXT, CSV, MD, JSON hoặc ZIP.';
          continue;
        }
        if (file.size === 0) {
          skippedMsg = 'Không thể tải lên tệp trống.';
          continue;
        }
        if (file.size > MAX_FILE_BYTES) {
          skippedMsg = 'Mỗi tệp không được vượt quá 20 MB.';
          continue;
        }
        const localId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        accepted.push({
          localId,
          file,
          progress: 0,
          status: 'uploading',
        });
      }

      if (skippedMsg) {
        setMediaSelectError(skippedMsg);
      }
      if (accepted.length === 0) return;

      setPendingFiles((prev) => [...prev, ...accepted]);
      const convId = activeConversation.conversationId;
      accepted.forEach((item) => {
        uploadSinglePendingFile(item.localId, item.file, convId);
      });
    },
    [activeConversation, uploadSinglePendingFile]
  );

  const enqueueDroppedFiles = useCallback(
    (files: File[]) => {
      if (files.length === 0) return;
      const images: File[] = [];
      const docs: File[] = [];
      for (const file of files) {
        if (file.type && ACCEPTED_IMAGE_TYPES.has(file.type)) {
          images.push(file);
        } else {
          docs.push(file);
        }
      }
      if (images.length > 0) enqueueImages(images);
      if (docs.length > 0) enqueueFiles(docs);
    },
    [enqueueFiles, enqueueImages]
  );

  function handleImageFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files ?? []);
    event.target.value = '';
    enqueueImages(selected);
  }

  function handleDocFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files ?? []);
    event.target.value = '';
    enqueueFiles(selected);
  }

  function handleDragEnter(event: React.DragEvent<HTMLElement>) {
    if (!event.dataTransfer?.types?.includes('Files')) return;
    event.preventDefault();
    dragDepthRef.current += 1;
    setIsDragOver(true);
  }

  function handleDragOver(event: React.DragEvent<HTMLElement>) {
    if (!event.dataTransfer?.types?.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  }

  function handleDragLeave(event: React.DragEvent<HTMLElement>) {
    if (!event.dataTransfer?.types?.includes('Files')) return;
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragOver(false);
    }
  }

  function handleDrop(event: React.DragEvent<HTMLElement>) {
    if (!event.dataTransfer?.types?.includes('Files')) return;
    event.preventDefault();
    dragDepthRef.current = 0;
    setIsDragOver(false);
    const dropped = Array.from(event.dataTransfer.files ?? []);
    enqueueDroppedFiles(dropped);
  }

  function handleComposerPaste(event: React.ClipboardEvent<HTMLTextAreaElement>) {
    const items = Array.from(event.clipboardData?.items ?? []);
    const imageFiles: File[] = [];
    for (const item of items) {
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) imageFiles.push(file);
      }
    }
    if (imageFiles.length > 0) {
      event.preventDefault();
      enqueueImages(imageFiles);
    }
  }

  function handleRetryPendingImage(localId: string) {
    if (!activeConversation) return;
    const target = pendingImagesRef.current.find((item) => item.localId === localId);
    if (!target) return;
    setPendingImages((prev) =>
      prev.map((item) =>
        item.localId === localId
          ? { ...item, status: 'uploading', progress: 0, error: undefined }
          : item
      )
    );
    uploadSinglePendingImage(localId, target.file, activeConversation.conversationId);
  }

  function handleRemovePendingImage(localId: string) {
    const target = pendingImagesRef.current.find((item) => item.localId === localId);
    if (target) {
      URL.revokeObjectURL(target.previewUrl);
      if (target.attachment?.id != null) {
        void deleteAttachment(target.attachment.id).catch(() => {
          // Best-effort cleanup of unlinked upload
        });
      }
    }
    setPendingImages((prev) => prev.filter((item) => item.localId !== localId));
    setMediaSelectError(null);
  }

  function handleRetryPendingFile(localId: string) {
    if (!activeConversation) return;
    const target = pendingFilesRef.current.find((item) => item.localId === localId);
    if (!target) return;
    setPendingFiles((prev) =>
      prev.map((item) =>
        item.localId === localId
          ? { ...item, status: 'uploading', progress: 0, error: undefined }
          : item
      )
    );
    uploadSinglePendingFile(localId, target.file, activeConversation.conversationId);
  }

  function handleRemovePendingFile(localId: string) {
    const target = pendingFilesRef.current.find((item) => item.localId === localId);
    if (target?.attachment?.id != null) {
      void deleteAttachment(target.attachment.id).catch(() => {
        // Best-effort cleanup of unlinked upload
      });
    }
    setPendingFiles((prev) => prev.filter((item) => item.localId !== localId));
    setMediaSelectError(null);
  }

  const totalPendingCount = pendingImages.length + pendingFiles.length;
  const hasUploadingAttachments =
    pendingImages.some((img) => img.status === 'uploading') ||
    pendingFiles.some((f) => f.status === 'uploading');
  const readyAttachmentIds = [
    ...pendingImages
      .filter((img) => img.status === 'ready' && img.attachment != null)
      .map((img) => img.attachment!.id),
    ...pendingFiles
      .filter((f) => f.status === 'ready' && f.attachment != null)
      .map((f) => f.attachment!.id),
  ];
  const canSend =
    !sending &&
    !hasUploadingAttachments &&
    (Boolean(draft.trim()) || readyAttachmentIds.length > 0);

  async function submitDraft() {
    if (!activeConversation || !canSend) return;
    const text = draft.trim();
    const attachmentIds = readyAttachmentIds;
    if (!text && attachmentIds.length === 0) return;

    stopTyping(activeConversation.conversationId);
    const sent = await onSendMessage(text, attachmentIds);
    if (sent) {
      pendingImagesRef.current.forEach((item) => {
        if (item.status === 'ready') {
          URL.revokeObjectURL(item.previewUrl);
        }
      });
      setPendingImages((prev) => prev.filter((item) => item.status !== 'ready'));
      setPendingFiles((prev) => prev.filter((item) => item.status !== 'ready'));
      setMediaSelectError(null);
      setDraft('');
      textareaRef.current?.focus();
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitDraft();
  }

  function handleComposerKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void submitDraft();
    }
  }

  if (!activeConversation) {
    return (
      <main className="main">
        <div className="empty-chat-shell">
          <div className="empty-mobile-bar">
            <button
              type="button"
              className="icon-btn"
              onClick={onToggleSidebar}
              aria-label="Mở danh sách hội thoại"
            >
              <Menu size={20} />
            </button>
            <div className="wordmark">
              CHAT<span>ZUN</span>
            </div>
          </div>

          <div className="empty-chat-view">
            <div className="empty-hero-visual" aria-hidden="true">
              <div className="empty-hero-glow" />
              <span className="empty-orbit-chip chip-left">
                <ImagePlus size={15} />
              </span>
              <div className="empty-hero-badge">
                <MessageSquare size={26} />
              </div>
              <span className="empty-orbit-chip chip-right">
                <Sparkles size={15} />
              </span>
            </div>

            <h2>
              {currentUser
                ? `Xin chào, ${currentUser.username}!`
                : 'Bắt đầu cuộc trò chuyện'}
            </h2>
            <p>
              Chọn một hội thoại từ danh sách bên trái hoặc khởi tạo cuộc trò chuyện mới để nhắn tin,
              chia sẻ hình ảnh và tài liệu tức thời.
            </p>

            <div className="empty-feature-pills" aria-label="Tính năng nổi bật">
              <span className="empty-feature-pill">
                <Zap size={13} aria-hidden="true" />
                Thời gian thực
              </span>
              <span className="empty-feature-pill">
                <ImagePlus size={13} aria-hidden="true" />
                Ảnh &amp; Tài liệu
              </span>
              <span className="empty-feature-pill">
                <Users size={13} aria-hidden="true" />
                Nhóm linh hoạt
              </span>
            </div>

            <button type="button" className="primary-btn empty-cta-btn" onClick={onOpenNewChat}>
              <Plus size={17} />
              <span>Cuộc trò chuyện mới</span>
            </button>
          </div>
        </div>
      </main>
    );
  }

  const displayName = getConversationDisplayName(activeConversation);
  const isPeerOnline =
    activeConversation.conversationType === 'DIRECT' &&
    Boolean(
      activeConversation.participantUsername &&
        onlineUsers.has(activeConversation.participantUsername)
    );
  const statusLabel =
    wsStatus === 'connected'
      ? 'Trực tuyến'
      : wsStatus === 'connecting'
        ? 'Đang kết nối...'
        : 'Ngoại tuyến';

  const typingText =
    typingUsers.length === 1
      ? `${typingUsers[0]} đang nhập...`
      : typingUsers.length > 1
        ? 'Nhiều người đang nhập...'
        : null;

  return (
    <main
      className="main"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <FileDropOverlay visible={isDragOver} />
      <header className="chat-header">
        <div className="chat-header-person">
          <button
            type="button"
            className="icon-btn mobile-only"
            onClick={onToggleSidebar}
            aria-label="Mở danh sách hội thoại"
          >
            <Menu size={20} />
          </button>
          <Avatar
            initials={getInitials(displayName)}
            src={
              activeConversation.conversationType === 'DIRECT'
                ? activeConversation.participantAvatarUrl
                : null
            }
            alt={displayName}
            tone={getTone(activeConversation.conversationId)}
            online={isPeerOnline}
          />
          <div className="chat-header-title-wrap">
            <h1>{displayName}</h1>
            <p className="chat-status">
              {activeConversation.conversationType === 'DIRECT' && isPeerOnline ? (
                <>
                  <span className="presence-dot-inline" />
                  <span className="status-online-text">Đang hoạt động</span>
                </>
              ) : (
                <>
                  <span className={`ws-dot ${wsStatus}`} />
                  <span>
                    {activeConversation.conversationType === 'DIRECT'
                      ? 'Trò chuyện trực tiếp'
                      : `${activeConversation.memberCount ?? 0} thành viên`}
                  </span>
                  <span>({statusLabel})</span>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="header-actions">
          <button
            type="button"
            className={`icon-btn ${isSearchOpen ? 'active' : ''}`}
            onClick={() => {
              setIsSearchOpen((open) => {
                if (open) {
                  setSearchQuery('');
                }
                return !open;
              });
            }}
            title="Tìm kiếm tin nhắn"
            aria-label="Tìm kiếm tin nhắn"
            aria-pressed={isSearchOpen}
          >
            <Search size={18} />
          </button>
          <button
            type="button"
            className={`icon-btn ${detailsOpen ? 'active' : ''}`}
            onClick={onToggleDetails}
            title="Chi tiết cuộc trò chuyện"
            aria-label="Chi tiết cuộc trò chuyện"
            aria-pressed={detailsOpen}
          >
            <PanelRight size={19} />
          </button>
        </div>
      </header>

      {isSearchOpen && (
        <div className="chat-search-panel" role="search" aria-label="Tìm kiếm trong cuộc trò chuyện">
          <div className="chat-search-bar">
            <Search size={15} className="chat-search-icon" aria-hidden="true" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(event) => handleSearchQueryChange(event.target.value)}
              placeholder="Tìm tin nhắn trong cuộc trò chuyện..."
              aria-label="Từ khóa tìm kiếm tin nhắn"
            />
            {searchQuery && (
              <button
                type="button"
                className="search-clear-btn"
                onClick={() => {
                  handleSearchQueryChange('');
                  searchInputRef.current?.focus();
                }}
                aria-label="Xóa từ khóa"
              >
                <X size={14} />
              </button>
            )}
            <button
              type="button"
              className="icon-btn"
              onClick={closeSearch}
              aria-label="Đóng tìm kiếm"
              title="Đóng tìm kiếm (Esc)"
            >
              <X size={16} />
            </button>
          </div>

          {(searchLoading || searchError || hasSearched) && (
            <div className="chat-search-results">
              {searchLoading && <div className="chat-search-state">Đang tìm kiếm...</div>}
              {!searchLoading && searchError && (
                <div className="chat-search-state error" role="alert">
                  {searchError}
                </div>
              )}
              {!searchLoading && !searchError && hasSearched && searchResults.length === 0 && (
                <div className="chat-search-state">
                  Không tìm thấy tin nhắn nào khớp với &ldquo;{searchQuery.trim()}&rdquo;.
                </div>
              )}
              {!searchLoading && !searchError && searchResults.length > 0 && (
                <ul className="chat-search-list">
                  {searchResults.map((result) => (
                    <li key={result.id} className="chat-search-item">
                      <div className="chat-search-item-meta">
                        <strong>
                          {result.senderUsername === currentUser?.username
                            ? 'Bạn'
                            : result.senderUsername}
                        </strong>
                        <span>{formatTime(result.createdAt)}</span>
                      </div>
                      <p className="chat-search-item-text">
                        {renderHighlightedSnippet(result.content, searchQuery)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      {sendError && (
        <div className="chat-error-banner" role="alert">
          <span className="chat-error-banner-text">
            <AlertCircle size={16} />
            <span>{sendError}</span>
          </span>
          <button
            type="button"
            className="icon-btn"
            onClick={onDismissSendError}
            aria-label="Đóng thông báo lỗi"
          >
            <X size={16} />
          </button>
        </div>
      )}

      <div className="messages-wrap">
        <section
          className="messages"
          aria-label="Nội dung tin nhắn"
          ref={messagesSectionRef}
          onScroll={onMessagesScroll}
          onLoadCapture={() => {
            if (!showScrollToBottom && messagesSectionRef.current) {
              messagesSectionRef.current.scrollTop = messagesSectionRef.current.scrollHeight;
            }
          }}
        >
          {hasMoreMessages && !loadingMessages && (
            <div className="load-older-wrap">
              <button
                type="button"
                className="load-older-btn"
                onClick={onLoadOlderMessages}
                disabled={loadingOlder}
              >
                <ChevronUp size={15} />
                <span>{loadingOlder ? 'Đang tải...' : 'Tải tin nhắn cũ hơn'}</span>
              </button>
            </div>
          )}

          {loadingMessages && (
            <div className="skeleton-messages" aria-busy="true" aria-label="Đang tải tin nhắn">
              <div className="skeleton-msg">
                <div className="skeleton-avatar" style={{ width: 30, height: 30 }} />
                <div className="skeleton-bubble" style={{ width: '48%' }} />
              </div>
              <div className="skeleton-msg mine">
                <div className="skeleton-bubble" style={{ width: '36%' }} />
              </div>
              <div className="skeleton-msg">
                <div className="skeleton-avatar" style={{ width: 30, height: 30 }} />
                <div className="skeleton-bubble" style={{ width: '60%' }} />
              </div>
            </div>
          )}

          {messagesError && (
            <div className="state-notice error" role="alert">
              <AlertCircle size={18} />
              <span>{messagesError}</span>
              <button type="button" className="link-btn" onClick={onReloadMessages}>
                Thử tải lại
              </button>
            </div>
          )}

          {!loadingMessages && !messagesError && messages.length === 0 && (
            <div className="empty-thread-card">
              <Avatar
                initials={getInitials(displayName)}
                src={
                  activeConversation.conversationType === 'DIRECT'
                    ? activeConversation.participantAvatarUrl
                    : null
                }
                alt={displayName}
                tone={getTone(activeConversation.conversationId)}
                size="lg"
                online={isPeerOnline}
              />
              <h3>Bắt đầu trò chuyện cùng {displayName}</h3>
              <p>
                Chưa có tin nhắn nào tại đây. Chọn nhanh lời chào bên dưới hoặc nhập nội dung để mở
                đầu cuộc trò chuyện!
              </p>
              <div className="icebreaker-chips">
                {['👋 Xin chào!', '✨ Rất vui được kết nối!', '🚀 Bắt đầu trao đổi nhé!'].map(
                  (promptText) => (
                    <button
                      key={promptText}
                      type="button"
                      className="icebreaker-chip"
                      onClick={() => {
                        setDraft(promptText);
                        textareaRef.current?.focus();
                      }}
                    >
                      {promptText}
                    </button>
                  )
                )}
              </div>
            </div>
          )}

          {!loadingMessages &&
            messages.map((message, index) => {
              const prev = index > 0 ? messages[index - 1] : undefined;
              const next = index < messages.length - 1 ? messages[index + 1] : undefined;
              const prevDateKey = prev ? getDateKey(prev.createdAt) : '';
              const currentDateKey = getDateKey(message.createdAt);
              const nextDateKey = next ? getDateKey(next.createdAt) : '';
              const showDaySeparator = Boolean(currentDateKey && currentDateKey !== prevDateKey);
              const nextStartsNewDay = Boolean(nextDateKey && nextDateKey !== currentDateKey);
              const isGrouped = !showDaySeparator && shouldGroupMessages(prev, message);
              const isLastInGroup = !next || nextStartsNewDay || !shouldGroupMessages(message, next);
              const isMine =
                Boolean(currentUser) && message.senderUsername === currentUser?.username;

              return (
                <Fragment key={message.id}>
                  {showDaySeparator && (
                    <div className="day-separator" role="separator">
                      <span>{formatDayLabel(message.createdAt)}</span>
                    </div>
                  )}
                  <MessageItem
                    message={message}
                    currentUsername={currentUser?.username ?? null}
                    isMine={isMine}
                    isGrouped={isGrouped}
                    isLastInGroup={isLastInGroup}
                    isSeen={isMine && message.id === latestSeenOwnMessageId}
                    userInitials={userInitials}
                    userAvatarUrl={userAvatarUrl}
                    isMenuOpen={activeMenuMessageId === message.id}
                    isEditing={editingMessageId === message.id}
                    editDraft={editDraft}
                    editLoading={editLoading}
                    editError={editError}
                    onToggleMenu={(id) =>
                      setActiveMenuMessageId((prevId) => (prevId === id ? null : id))
                    }
                    onStartEdit={handleStartEdit}
                    onEditDraftChange={setEditDraft}
                    onSaveEdit={handleSaveEdit}
                    onCancelEdit={handleCancelEdit}
                    onRequestDelete={(msg) => {
                      setActiveMenuMessageId(null);
                      onRequestDeleteMessage(msg);
                    }}
                    onReact={(msgId, emoji) => {
                      void onReactMessage(msgId, emoji);
                    }}
                    onOpenImageLightbox={(images, idx, originRect) =>
                      setLightbox({ images, index: idx, originRect })
                    }
                  />
                </Fragment>
              );
            })}
        </section>

        {showScrollToBottom && !loadingMessages && messages.length > 0 && (
          <button type="button" className="jump-latest-btn" onClick={onJumpToLatest}>
            <ArrowDown size={14} />
            <span>Cuộn xuống mới nhất</span>
          </button>
        )}
      </div>

      <div className="composer-wrap">
        {typingText && (
          <div className="typing-indicator" aria-live="polite">
            <span className="typing-dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span>{typingText}</span>
          </div>
        )}

        {mediaSelectError && (
          <div className="composer-media-error" role="alert">
            <AlertCircle size={14} />
            <span>{mediaSelectError}</span>
            <button
              type="button"
              className="composer-media-error-close"
              onClick={() => setMediaSelectError(null)}
              aria-label="Đóng thông báo lỗi tệp"
            >
              <X size={13} />
            </button>
          </div>
        )}

        <UploadProgressPanel
          items={pendingFiles}
          onRetry={handleRetryPendingFile}
          onRemove={handleRemovePendingFile}
        />

        {pendingImages.length > 0 && (
          <div className="composer-media-strip" aria-label="Ảnh đã chọn">
            {pendingImages.map((item) => (
              <div
                key={item.localId}
                className={`composer-media-item ${item.status}`}
                title={item.error || item.file.name}
              >
                <img src={item.previewUrl} alt={item.file.name} />
                {item.status === 'uploading' && (
                  <div className="composer-media-progress" aria-label={`Đang tải lên ${item.progress}%`}>
                    <div
                      className="composer-media-progress-bar"
                      style={{ width: `${Math.max(8, item.progress)}%` }}
                    />
                  </div>
                )}
                {item.status === 'error' && (
                  <button
                    type="button"
                    className="composer-media-retry"
                    onClick={() => handleRetryPendingImage(item.localId)}
                    title={item.error || 'Thử tải lại'}
                    aria-label={`Thử tải lại ${item.file.name}`}
                  >
                    <RotateCw size={15} />
                  </button>
                )}
                <button
                  type="button"
                  className="composer-media-remove"
                  onClick={() => handleRemovePendingImage(item.localId)}
                  aria-label={`Xóa ảnh ${item.file.name}`}
                  title="Xóa ảnh"
                >
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>
        )}

        <form className="composer" onSubmit={handleSubmit}>
          <input
            ref={imageInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            multiple
            className="sr-only-input"
            onChange={handleImageFileChange}
            aria-label="Chọn ảnh để gửi"
          />
          <input
            ref={fileInputRef}
            type="file"
            accept={FILE_INPUT_ACCEPT}
            multiple
            className="sr-only-input"
            onChange={handleDocFileChange}
            aria-label="Chọn tệp đính kèm để gửi"
          />
          <button
            type="button"
            className="composer-tool-btn"
            onClick={() => imageInputRef.current?.click()}
            disabled={sending || totalPendingCount >= MAX_PENDING_ATTACHMENTS}
            title="Gửi hình ảnh"
            aria-label="Gửi hình ảnh"
          >
            <ImagePlus size={18} />
          </button>
          <button
            type="button"
            className="composer-tool-btn"
            onClick={() => fileInputRef.current?.click()}
            disabled={sending || totalPendingCount >= MAX_PENDING_ATTACHMENTS}
            title="Đính kèm tệp"
            aria-label="Đính kèm tệp"
          >
            <Paperclip size={18} />
          </button>
          <div ref={emojiWrapRef} className="composer-emoji-wrap">
            <button
              ref={emojiToggleRef}
              type="button"
              className={`composer-tool-btn ${isEmojiPickerOpen ? 'active' : ''}`}
              onClick={() => setIsEmojiPickerOpen((open) => !open)}
              disabled={sending}
              title="Chèn biểu tượng cảm xúc"
              aria-label="Chèn biểu tượng cảm xúc"
              aria-haspopup="dialog"
              aria-expanded={isEmojiPickerOpen}
            >
              <Smile size={18} />
            </button>
            {isEmojiPickerOpen && (
              <div className="composer-emoji-popover">
                <EmojiPicker
                  onSelect={handleInsertEmoji}
                  onClose={() => {
                    setIsEmojiPickerOpen(false);
                    emojiToggleRef.current?.focus();
                  }}
                />
              </div>
            )}
          </div>
          <textarea
            ref={textareaRef}
            rows={1}
            value={draft}
            onChange={(event) => handleDraftChange(event.target.value)}
            onKeyDown={handleComposerKeyDown}
            onPaste={handleComposerPaste}
            placeholder={`Nhắn tin cho ${displayName}...`}
            aria-label="Nhập tin nhắn"
            disabled={sending}
          />
          <button
            className="send-btn"
            type="submit"
            aria-label="Gửi tin nhắn"
            disabled={!canSend}
          >
            <ArrowUp size={18} />
          </button>
        </form>
        <p className="composer-hint">Enter để gửi, Shift + Enter để xuống dòng</p>
      </div>

      {lightbox && (
        <ImageLightbox
          images={lightbox.images}
          initialIndex={lightbox.index}
          originRect={lightbox.originRect}
          onClose={() => setLightbox(null)}
        />
      )}
    </main>
  );
}
