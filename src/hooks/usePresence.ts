import { useCallback, useEffect, useState } from 'react';
import { getOnlineUsers } from '../api/chat';
import { wsManager } from '../api/websocket';
import type { AuthUser } from '../types/auth';

export function usePresence(currentUser: AuthUser | null) {
  const [onlineUsers, setOnlineUsers] = useState<Set<string>>(() => new Set());

  const fetchOnline = useCallback(async () => {
    try {
      const users = await getOnlineUsers();
      setOnlineUsers(new Set(users));
    } catch (err) {
      console.error('Không thể tải danh sách người dùng trực tuyến:', err);
    }
  }, []);

  useEffect(() => {
    if (!currentUser) return;

    let cancelled = false;
    void getOnlineUsers()
      .then((users) => {
        if (!cancelled) {
          setOnlineUsers(new Set(users));
        }
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('Không thể tải danh sách người dùng trực tuyến:', err);
        }
      });

    const unsubscribePresence = wsManager.subscribeToPresence((event) => {
      if (!event.username) return;
      setOnlineUsers((prev) => {
        const has = prev.has(event.username);
        if (event.online && has) return prev;
        if (!event.online && !has) return prev;
        const next = new Set(prev);
        if (event.online) {
          next.add(event.username);
        } else {
          next.delete(event.username);
        }
        return next;
      });
    });

    const unsubscribeReconnect = wsManager.onReconnect(() => {
      void fetchOnline();
    });

    return () => {
      cancelled = true;
      unsubscribePresence();
      unsubscribeReconnect();
    };
  }, [currentUser, fetchOnline]);

  const reset = useCallback(() => {
    setOnlineUsers(new Set());
  }, []);

  return {
    onlineUsers: currentUser ? onlineUsers : new Set<string>(),
    reset,
  };
}
