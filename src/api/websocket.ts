import { Client, type StompSubscription } from '@stomp/stompjs';
import type { ErrorResponse } from '../types/auth';
import type { PresenceEvent, WsChatMessageEvent, WsConnectionStatus } from '../types/chat';
import { API_BASE_URL, clearAuthSession, getStoredToken, UNAUTHORIZED_EVENT } from './client';

type StatusListener = (status: WsConnectionStatus) => void;
type MessageEventListener = (event: WsChatMessageEvent) => void;
type AccountEventListener = (event: WsChatMessageEvent) => void;
type ErrorEventListener = (error: ErrorResponse) => void;
type PresenceEventListener = (event: PresenceEvent) => void;
type ReconnectListener = () => void;

export class WebSocketManager {
  private client: Client | null = null;
  private connectionToken: string | null = null;
  private currentSubscription: StompSubscription | null = null;
  private accountSubscription: StompSubscription | null = null;
  private errorSubscription: StompSubscription | null = null;
  private presenceSubscription: StompSubscription | null = null;
  private currentConversationId: number | null = null;
  private currentEventListener: MessageEventListener | null = null;
  private accountEventListener: AccountEventListener | null = null;
  private errorEventListener: ErrorEventListener | null = null;
  private presenceEventListener: PresenceEventListener | null = null;
  private statusListeners = new Set<StatusListener>();
  private reconnectListeners = new Set<ReconnectListener>();
  private status: WsConnectionStatus = 'disconnected';
  private hasConnectedOnce = false;

  public getStatus(): WsConnectionStatus {
    return this.status;
  }

  public onStatusChange(listener: StatusListener): () => void {
    this.statusListeners.add(listener);
    listener(this.status);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  public onReconnect(listener: ReconnectListener): () => void {
    this.reconnectListeners.add(listener);
    return () => {
      this.reconnectListeners.delete(listener);
    };
  }

  private setStatus(newStatus: WsConnectionStatus): void {
    if (this.status !== newStatus) {
      this.status = newStatus;
      this.statusListeners.forEach((listener) => listener(newStatus));
    }
  }

  /**
   * Khởi tạo kết nối STOMP với JWT token (giữ nguyên các listener đã đăng ký).
   */
  public connect(token: string): void {
    if (this.client && this.client.active && this.connectionToken === token) {
      return;
    }

    this.teardownClient();
    this.connectionToken = token;
    this.hasConnectedOnce = false;
    this.setStatus('connecting');

    const brokerURL = this.resolveBrokerUrl();

    const client = new Client({
      brokerURL,
      connectHeaders: {
        Authorization: `Bearer ${token}`,
      },
      reconnectDelay: 4000,
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,
      debug: (msg: string) => {
        if (import.meta.env.DEV) {
          console.debug('[STOMP]', msg);
        }
      },
      onConnect: () => {
        if (this.client !== client) return;
        const isReconnect = this.hasConnectedOnce;
        this.hasConnectedOnce = true;

        this.setStatus('connected');
        this.currentSubscription = null;
        this.accountSubscription = null;
        this.errorSubscription = null;
        this.presenceSubscription = null;

        this.subscribeToAccountInternal();
        this.subscribeToErrorsInternal();
        this.subscribeToPresenceInternal();
        if (this.currentConversationId !== null && this.currentEventListener !== null) {
          this.subscribeInternal(this.currentConversationId, this.currentEventListener);
        }

        if (isReconnect) {
          this.reconnectListeners.forEach((listener) => listener());
        }
      },
      onDisconnect: () => {
        if (this.client !== client) return;
        this.currentSubscription = null;
        this.accountSubscription = null;
        this.errorSubscription = null;
        this.presenceSubscription = null;
        this.setStatus('disconnected');
      },
      onStompError: (frame) => {
        if (this.client !== client) return;
        console.warn('[STOMP Error]', frame.headers['message'], frame.body);
        this.setStatus('disconnected');

        const errorText = `${frame.headers['message'] || ''} ${frame.body || ''}`;
        if (/jwt.*(không hợp lệ|hết hạn|invalid|expired)/i.test(errorText)) {
          const currentToken = getStoredToken();
          if (currentToken === token) {
            clearAuthSession();
            window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT));
          } else if (currentToken) {
            this.connect(currentToken);
          } else {
            this.disconnect();
          }
        }
      },
      onWebSocketClose: () => {
        if (this.client !== client) return;
        this.currentSubscription = null;
        this.accountSubscription = null;
        this.errorSubscription = null;
        this.presenceSubscription = null;
        this.setStatus('disconnected');
      },
    });

    this.client = client;
    client.activate();
  }

  private resolveBrokerUrl(): string {
    const customWsUrl = import.meta.env.VITE_WS_URL;
    if (customWsUrl) {
      return customWsUrl;
    }
    if (API_BASE_URL) {
      const wsProtocol = API_BASE_URL.startsWith('https://') ? 'wss:' : 'ws:';
      const hostPath = API_BASE_URL.replace(/^https?:\/\//, '');
      return `${wsProtocol}//${hostPath}/ws`;
    }
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}/ws`;
  }

  public subscribeToAccountEvents(listener: AccountEventListener): () => void {
    this.accountEventListener = listener;
    this.subscribeToAccountInternal();

    return () => {
      if (this.accountEventListener !== listener) return;
      this.unsubscribeAccount();
      this.accountEventListener = null;
    };
  }

  public subscribeToErrors(listener: ErrorEventListener): () => void {
    this.errorEventListener = listener;
    this.subscribeToErrorsInternal();

    return () => {
      if (this.errorEventListener !== listener) return;
      this.unsubscribeErrors();
      this.errorEventListener = null;
    };
  }

  public subscribeToPresence(listener: PresenceEventListener): () => void {
    this.presenceEventListener = listener;
    this.subscribeToPresenceInternal();

    return () => {
      if (this.presenceEventListener !== listener) return;
      this.unsubscribePresence();
      this.presenceEventListener = null;
    };
  }

  private subscribeToAccountInternal(): void {
    if (!this.client?.connected || !this.accountEventListener || this.accountSubscription) {
      return;
    }

    try {
      this.accountSubscription = this.client.subscribe('/user/queue/conversations', (frame) => {
        try {
          this.accountEventListener?.(JSON.parse(frame.body) as WsChatMessageEvent);
        } catch (err) {
          console.error('Không thể parse sự kiện đồng bộ cuộc trò chuyện:', err);
        }
      });
    } catch (err) {
      console.warn('Lỗi khi đăng ký sự kiện đồng bộ cuộc trò chuyện:', err);
    }
  }

  private subscribeToErrorsInternal(): void {
    if (!this.client?.connected || !this.errorEventListener || this.errorSubscription) {
      return;
    }

    try {
      this.errorSubscription = this.client.subscribe('/user/queue/errors', (frame) => {
        try {
          this.errorEventListener?.(JSON.parse(frame.body) as ErrorResponse);
        } catch (err) {
          console.error('Không thể parse lỗi WebSocket:', err);
        }
      });
    } catch (err) {
      console.warn('Lỗi khi đăng ký hàng đợi lỗi WebSocket:', err);
    }
  }

  private subscribeToPresenceInternal(): void {
    if (!this.client?.connected || !this.presenceEventListener || this.presenceSubscription) {
      return;
    }

    try {
      this.presenceSubscription = this.client.subscribe('/topic/presence', (frame) => {
        try {
          this.presenceEventListener?.(JSON.parse(frame.body) as PresenceEvent);
        } catch (err) {
          console.error('Không thể parse sự kiện trạng thái trực tuyến:', err);
        }
      });
    } catch (err) {
      console.warn('Lỗi khi đăng ký kênh trạng thái trực tuyến:', err);
    }
  }

  /**
   * Đăng ký nhận tin nhắn của một cuộc trò chuyện
   */
  public subscribeToConversation(
    conversationId: number,
    listener: MessageEventListener
  ): () => void {
    this.currentConversationId = conversationId;
    this.currentEventListener = listener;

    if (this.client && this.client.connected) {
      this.subscribeInternal(conversationId, listener);
    }

    return () => {
      if (this.currentConversationId === conversationId && this.currentEventListener === listener) {
        this.unsubscribeCurrent();
        this.currentConversationId = null;
        this.currentEventListener = null;
      }
    };
  }

  private subscribeInternal(
    conversationId: number,
    listener: MessageEventListener
  ): void {
    this.unsubscribeCurrent();

    if (!this.client || !this.client.connected) {
      return;
    }

    const destination = `/topic/conversations/${conversationId}`;
    try {
      this.currentSubscription = this.client.subscribe(destination, (frame) => {
        try {
          const payload = JSON.parse(frame.body) as WsChatMessageEvent;
          listener(payload);
        } catch (err) {
          console.error('Không thể parse dữ liệu tin nhắn STOMP:', err);
        }
      });
    } catch (err) {
      console.warn('Lỗi khi subscribe topic:', destination, err);
    }
  }

  private unsubscribeCurrent(): void {
    if (this.currentSubscription) {
      try {
        this.currentSubscription.unsubscribe();
      } catch {
        // bỏ qua lỗi nếu kết nối đã đóng
      }
      this.currentSubscription = null;
    }
  }

  private unsubscribeAccount(): void {
    if (!this.accountSubscription) return;
    try {
      this.accountSubscription.unsubscribe();
    } catch {
      // Ignore subscriptions from a closed socket.
    }
    this.accountSubscription = null;
  }

  private unsubscribeErrors(): void {
    if (!this.errorSubscription) return;
    try {
      this.errorSubscription.unsubscribe();
    } catch {
      // Ignore subscriptions from a closed socket.
    }
    this.errorSubscription = null;
  }

  private unsubscribePresence(): void {
    if (!this.presenceSubscription) return;
    try {
      this.presenceSubscription.unsubscribe();
    } catch {
      // Ignore subscriptions from a closed socket.
    }
    this.presenceSubscription = null;
  }

  private teardownClient(): void {
    this.unsubscribeCurrent();
    this.unsubscribeAccount();
    this.unsubscribeErrors();
    this.unsubscribePresence();

    const client = this.client;
    this.client = null;
    this.connectionToken = null;

    if (client) {
      try {
        client.deactivate();
      } catch {
        // ignore
      }
    }
  }

  /**
   * Gửi tin nhắn mới qua STOMP /app/chat.send
   */
  public sendMessage(
    conversationId: number,
    content: string,
    attachmentIds?: number[]
  ): boolean {
    if (!this.client || !this.client.connected) {
      return false;
    }

    try {
      this.client.publish({
        destination: '/app/chat.send',
        body: JSON.stringify({
          conversationId,
          content: content.trim(),
          ...(attachmentIds && attachmentIds.length > 0 ? { attachmentIds } : {}),
        }),
      });
      return true;
    } catch (err) {
      console.error('Lỗi khi gửi tin nhắn qua STOMP:', err);
      return false;
    }
  }

  /**
   * Sửa tin nhắn qua STOMP /app/chat.edit
   */
  public editMessage(messageId: number, content: string): boolean {
    if (!this.client || !this.client.connected) {
      return false;
    }

    try {
      this.client.publish({
        destination: '/app/chat.edit',
        body: JSON.stringify({
          messageId,
          content: content.trim(),
        }),
      });
      return true;
    } catch (err) {
      console.error('Lỗi khi sửa tin nhắn qua STOMP:', err);
      return false;
    }
  }

  /**
   * Xóa tin nhắn qua STOMP /app/chat.delete
   */
  public deleteMessage(messageId: number): boolean {
    if (!this.client || !this.client.connected) {
      return false;
    }

    try {
      this.client.publish({
        destination: '/app/chat.delete',
        body: JSON.stringify({
          messageId,
        }),
      });
      return true;
    } catch (err) {
      console.error('Lỗi khi xóa tin nhắn qua STOMP:', err);
      return false;
    }
  }

  /**
   * Gửi trạng thái đang nhập qua STOMP /app/chat.typing
   */
  public sendTyping(conversationId: number, typing: boolean): boolean {
    if (!this.client || !this.client.connected) {
      return false;
    }

    try {
      this.client.publish({
        destination: '/app/chat.typing',
        body: JSON.stringify({
          conversationId,
          typing,
        }),
      });
      return true;
    } catch (err) {
      console.error('Lỗi khi gửi trạng thái đang nhập qua STOMP:', err);
      return false;
    }
  }

  /**
   * Thêm, đổi hoặc bỏ biểu cảm (reaction) qua STOMP /app/chat.react
   */
  public sendReaction(messageId: number, emoji: string | null): boolean {
    if (!this.client || !this.client.connected) {
      return false;
    }

    try {
      this.client.publish({
        destination: '/app/chat.react',
        body: JSON.stringify({
          messageId,
          emoji,
        }),
      });
      return true;
    } catch (err) {
      console.error('Lỗi khi gửi biểu cảm qua STOMP:', err);
      return false;
    }
  }

  /**
   * Ngắt kết nối hoàn toàn và dọn dẹp mọi subscription + listener
   */
  public disconnect(): void {
    this.teardownClient();
    this.currentConversationId = null;
    this.currentEventListener = null;
    this.accountEventListener = null;
    this.errorEventListener = null;
    this.presenceEventListener = null;
    this.hasConnectedOnce = false;
    this.setStatus('disconnected');
  }

  public isConnected(): boolean {
    return Boolean(this.client && this.client.connected);
  }
}

export const wsManager = new WebSocketManager();
