import { useQuery } from "@tanstack/react-query";
import fetchClient from "@/api/fetch-client";
import type { HistoryResponse } from "@/types";

export const CHAT_HISTORY_QUERY_KEY = (sessionId: string) =>
  ["chatHistory", sessionId] as const;

export function useChatHistory(sessionId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: CHAT_HISTORY_QUERY_KEY(sessionId ?? ""),
    queryFn: async ({ signal }) => {
      const { data } = await fetchClient.post<HistoryResponse>(
        "/ai/chat/get-chat-history-list",
        { session_id: sessionId },
        { signal },
      );
      if (data.code !== 1000) throw new Error(data.message);
      return data;
    },
    enabled: !!sessionId && enabled,
  });
}
