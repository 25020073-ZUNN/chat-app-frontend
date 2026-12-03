import { beforeEach, describe, expect, it, vi } from 'vitest';

type StompCallback = (frame: { body: string }) => void;

interface MockClientInstance {
  config: {
    onConnect?: () => void;
    onDisconnect?: () => void;
    onWebSocketClose?: () => void;
  };
  active: boolean;
  connected: boolean;
  subscriptions: Map<string, StompCallback>;
  activate: ReturnType<typeof vi.fn>;
  deactivate: ReturnType<typeof vi.fn>;
  subscribe: ReturnType<typeof vi.fn>;
  publish: ReturnType<typeof vi.fn>;
  triggerConnect: () => void;
}

const mockClients: MockClientInstance[] = [];

vi.mock('@stomp/stompjs', () => {
  class MockClient {
    config: MockClientInstance['config'];
    active = false;
    connected = false;
    subscriptions = new Map<string, StompCallback>();
    activate = vi.fn(() => {
      this.active = true;
    });
    deactivate = vi.fn(() => {
      this.active = false;
      this.connected = false;
    });
    subscribe = vi.fn((destination: string, cb: StompCallback) => {
      this.subscriptions.set(destination, cb);
      return {
        unsubscribe: () => {
          this.subscriptions.delete(destination);
        },
      };
    });
    publish = vi.fn();

    constructor(config: MockClientInstance['config']) {
      this.config = config;
      mockClients.push(this as unknown as MockClientInstance);
    }

    triggerConnect() {
      this.connected = true;
      this.config.onConnect?.();
    }
  }

  return { Client: MockClient };
});

import { WebSocketManager } from './websocket';

describe('WebSocketManager', () => {
  beforeEach(() => {
    mockClients.length = 0;
  });

  it('preserves account, error, and conversation listeners across connect() token switch', () => {
    const manager = new WebSocketManager();
    const accountHandler = vi.fn();
    const errorHandler = vi.fn();
    const convHandler = vi.fn();

    manager.subscribeToAccountEvents(accountHandler);
    manager.subscribeToErrors(errorHandler);
    manager.subscribeToConversation(42, convHandler);

    manager.connect('token-1');
    mockClients[0].triggerConnect();

    // Switch token — listeners MUST survive reconnect
    manager.connect('token-2');
    const secondClient = mockClients[1];
    secondClient.triggerConnect();

    expect(secondClient.subscriptions.has('/user/queue/conversations')).toBe(true);
    expect(secondClient.subscriptions.has('/user/queue/errors')).toBe(true);
    expect(secondClient.subscriptions.has('/topic/conversations/42')).toBe(true);

    secondClient.subscriptions.get('/user/queue/errors')?.({
      body: JSON.stringify({ success: false, message: 'Không có quyền gửi tin nhắn' }),
    });
    expect(errorHandler).toHaveBeenCalledWith({
      success: false,
      message: 'Không có quyền gửi tin nhắn',
    });

    secondClient.subscriptions.get('/user/queue/conversations')?.({
      body: JSON.stringify({ type: 'CONVERSATION_DELETED', conversationId: 42 }),
    });
    expect(accountHandler).toHaveBeenCalledWith({
      type: 'CONVERSATION_DELETED',
      conversationId: 42,
    });
  });

  it('fires onReconnect only on subsequent connects, not initial connect', () => {
    const manager = new WebSocketManager();
    const onReconnect = vi.fn();
    manager.onReconnect(onReconnect);

    manager.connect('token-1');
    const client = mockClients[0];

    client.triggerConnect();
    expect(onReconnect).not.toHaveBeenCalled();

    // Simulate drop & reconnect
    client.connected = false;
    client.config.onWebSocketClose?.();
    client.triggerConnect();
    expect(onReconnect).toHaveBeenCalledTimes(1);
  });

  it('clears all listeners on disconnect()', () => {
    const manager = new WebSocketManager();
    const accountHandler = vi.fn();
    manager.subscribeToAccountEvents(accountHandler);

    manager.connect('token-1');
    mockClients[0].triggerConnect();
    manager.disconnect();

    manager.connect('token-2');
    mockClients[1].triggerConnect();
    expect(mockClients[1].subscriptions.has('/user/queue/conversations')).toBe(false);
  });

  it('subscribeToPresence receives events, persists across reconnect, and unsubscribes cleanly', () => {
    const manager = new WebSocketManager();
    const presenceHandler = vi.fn();

    const unsubscribe = manager.subscribeToPresence(presenceHandler);
    manager.connect('token-1');
    mockClients[0].triggerConnect();

    expect(mockClients[0].subscriptions.has('/topic/presence')).toBe(true);
    mockClients[0].subscriptions.get('/topic/presence')?.({
      body: JSON.stringify({ username: 'bob', online: true, lastSeenAt: null }),
    });
    expect(presenceHandler).toHaveBeenCalledWith({
      username: 'bob',
      online: true,
      lastSeenAt: null,
    });

    // Reconnect with new token — presence listener MUST persist
    manager.connect('token-2');
    mockClients[1].triggerConnect();
    expect(mockClients[1].subscriptions.has('/topic/presence')).toBe(true);

    // Unsubscribe cleans up subscription and prevents future reconnect re-subscription
    unsubscribe();
    expect(mockClients[1].subscriptions.has('/topic/presence')).toBe(false);

    manager.connect('token-3');
    mockClients[2].triggerConnect();
    expect(mockClients[2].subscriptions.has('/topic/presence')).toBe(false);
  });

  it('sendTyping publishes to /app/chat.typing when connected and returns false when disconnected', () => {
    const manager = new WebSocketManager();
    expect(manager.sendTyping(42, true)).toBe(false);

    manager.connect('token-1');
    mockClients[0].triggerConnect();

    expect(manager.sendTyping(42, true)).toBe(true);
    expect(mockClients[0].publish).toHaveBeenCalledWith({
      destination: '/app/chat.typing',
      body: JSON.stringify({ conversationId: 42, typing: true }),
    });
  });
});
