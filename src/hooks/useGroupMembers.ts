import { useCallback, useEffect, useRef, useState } from 'react';
import { getGroupMembers } from '../api/chat';
import type { AuthUser } from '../types/auth';
import type { MemberResponse } from '../types/chat';

interface UseGroupMembersOptions {
  currentUser: AuthUser | null;
  conversationId: number | null;
  isGroup: boolean;
}

interface MembersState {
  conversationId: number | null;
  members: MemberResponse[];
}

export function useGroupMembers({
  currentUser,
  conversationId,
  isGroup,
}: UseGroupMembersOptions) {
  const [state, setState] = useState<MembersState>({ conversationId: null, members: [] });
  const requestVersionRef = useRef(0);
  const activeConversationIdRef = useRef<number | null>(conversationId);

  useEffect(() => {
    activeConversationIdRef.current = conversationId;
  }, [conversationId]);

  const refreshMembers = useCallback(
    async (targetConversationId: number): Promise<MemberResponse[] | null> => {
      const requestVersion = ++requestVersionRef.current;
      try {
        const members = await getGroupMembers(targetConversationId);
        if (
          requestVersion !== requestVersionRef.current ||
          activeConversationIdRef.current !== targetConversationId
        ) {
          return null;
        }
        setState({ conversationId: targetConversationId, members });
        return members;
      } catch (err) {
        console.error('Không thể tải danh sách thành viên nhóm:', err);
        return null;
      }
    },
    []
  );

  // Only refetch when user, conversationId, or group status changes (NOT on every message!)
  useEffect(() => {
    if (!currentUser || conversationId === null || !isGroup) {
      requestVersionRef.current += 1;
      return;
    }

    const requestVersion = ++requestVersionRef.current;
    let cancelled = false;

    void (async () => {
      try {
        const members = await getGroupMembers(conversationId);
        if (
          cancelled ||
          requestVersion !== requestVersionRef.current ||
          activeConversationIdRef.current !== conversationId
        ) {
          return;
        }
        setState({ conversationId, members });
      } catch (err) {
        if (!cancelled) {
          console.error('Không thể tải danh sách thành viên nhóm:', err);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [currentUser, conversationId, isGroup]);

  const setGroupMembers = useCallback(
    (members: MemberResponse[]) => {
      setState({ conversationId, members });
    },
    [conversationId]
  );

  const reset = useCallback(() => {
    requestVersionRef.current += 1;
    setState({ conversationId: null, members: [] });
  }, []);

  const groupMembers =
    currentUser && isGroup && conversationId !== null && state.conversationId === conversationId
      ? state.members
      : [];

  return {
    groupMembers,
    setGroupMembers,
    refreshMembers,
    reset,
  };
}
