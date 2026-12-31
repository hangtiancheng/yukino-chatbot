import { currentToken, expireToken } from "@/stores/auth";
import type { ChatResponse, ModelType } from "@/types";
import fetchClient from "./fetch-client";
import { readChatStream } from "./stream";

export async function sendChat(
  input: { question: string; model_type: ModelType; session_id?: string },
  signal: AbortSignal,
  onChunk?: (answer: string) => void,
): Promise<ChatResponse> {
  const data = { ...input, request_id: crypto.randomUUID() };
  const path = "/ai/chat/";
  if (!onChunk) {
    const route = input.session_id
      ? "send-message-2-session"
      : "create-session-and-send-message";
    return (
      await fetchClient.post<ChatResponse>(path + route, data, {
        signal,
        timeout: 130000,
      })
    ).data;
  }
  const route = input.session_id
    ? "send-message-stream-2-session"
    : "create-session-and-send-message-stream";
  const token = currentToken();
  const response = await fetch("/api/v1" + path + route, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(data),
    signal: AbortSignal.any([signal, AbortSignal.timeout(130000)]),
  });
  if (response.status === 401) expireToken(token);
  if (
    !response.ok ||
    !response.body ||
    !response.headers.get("content-type")?.startsWith("text/event-stream")
  )
    throw new Error("Chat request failed");
  return readChatStream(response.body, onChunk);
}
 