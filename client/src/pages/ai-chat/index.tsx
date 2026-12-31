import { useEffect, useRef, useState } from "react";
import { useAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { sendChat } from "@/api/chat";
import {
  useSessions,
  useChatHistory,
  CHAT_HISTORY_QUERY_KEY,
  SESSIONS_QUERY_KEY,
} from "@/hooks/queries";
import useFileUpload from "@/hooks/use-file-upload";
import { modelAtom } from "@/stores/settings";
import type { HistoryResponse, Message } from "@/types";
import SessionSidebar from "./components/session-sidebar";
import ChatHeader from "./components/chat-header";
import ChatInput from "./components/chat-input";
import MessageList from "./components/message-list";

function AiChat() {
  const { t } = useTranslation();
  const client = useQueryClient();
  const [current, setCurrent] = useState<string | null>(null);
  const [selectedModel, setSelectedModel] = useAtom(modelAtom);
  const [isStreaming, setIsStreaming] = useState(false);
  const [pending, setPending] = useState<Message[] | null>(null);
  const active = useRef<AbortController | null>(null);
  const stream = useRef("");
  const drawer = useRef<HTMLDialogElement>(null);
  const sessions = useSessions();
  const history = useChatHistory(current, !pending);
  const { uploading, fileInputRef, triggerFileUpload, handleFileUpload } =
    useFileUpload();
  const busy = !!pending || history.isFetching;
  const saved = history.data?.history ?? [];
  const messages: Message[] =
    pending ??
    saved.map(({ content, is_user }) => ({
      content,
      role: is_user ? "user" : "ai",
    }));

  useEffect(() => {
    const desktop = matchMedia("(min-width: 64rem)");
    const close = () => drawer.current?.close();
    desktop.addEventListener("change", close);
    return () => {
      desktop.removeEventListener("change", close);
      active.current?.abort();
    };
  }, []);

  function selectSession(id: string | null) {
    if (active.current) return;
    drawer.current?.close();
    setCurrent(id);
  }

  async function sendMessage(question: string) {
    if (active.current || busy || history.isError) return false;
    const controller = new AbortController();
    active.current = controller;
    stream.current = "";
    setPending([
      ...messages,
      { role: "user", content: question },
      {
        role: "ai",
        content: "",
        status: isStreaming ? "streaming" : "thinking",
      },
    ]);
    try {
      const result = await sendChat(
        {
          question,
          model_type: selectedModel,
          session_id: current ?? undefined,
        },
        controller.signal,
        isStreaming
          ? (text) => {
              stream.current = text;
            }
          : undefined,
      );
      controller.signal.throwIfAborted();
      const id = result.session_id ?? current;
      if (!id || (current && current !== id))
        throw new Error("Missing session");
      if (result.code === 5003) {
        setCurrent(id);
        void client.invalidateQueries({ queryKey: CHAT_HISTORY_QUERY_KEY(id) });
        toast.error(t("chat.send_failed"));
        return false;
      }
      if (result.code !== 1000 || !result.answer)
        throw new Error("Send failed");
      client.setQueryData<HistoryResponse>(CHAT_HISTORY_QUERY_KEY(id), {
        code: 1000,
        history: [
          ...saved,
          { is_user: true, content: question },
          { is_user: false, content: result.answer },
        ],
      });
      setCurrent(id);
      return true;
    } catch {
      if (!controller.signal.aborted) {
        toast.error(t(isStreaming ? "chat.stream_error" : "chat.send_failed"));
        if (current)
          void client.invalidateQueries({
            queryKey: CHAT_HISTORY_QUERY_KEY(current),
          });
      }
      return false;
    } finally {
      active.current = null;
      if (!controller.signal.aborted) {
        setPending(null);
        void client.invalidateQueries({ queryKey: SESSIONS_QUERY_KEY });
      }
    }
  }

  const sidebar = (
    <SessionSidebar
      sessions={(sessions.data?.sessions ?? []).map(({ id, title }) => ({
        id,
        name: title,
      }))}
      disabled={!!pending}
      currentSessionId={current}
      onCreateNewSession={() => selectSession(null)}
      onSwitch={selectSession}
      error={sessions.isError}
      onRetry={() => void sessions.refetch()}
    />
  );
  return (
    <div className="flex h-dvh overflow-hidden bg-background pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]">
      <div className="hidden lg:flex">{sidebar}</div>
      <dialog
        ref={drawer}
        aria-label={t("chat.sessions")}
        className="m-0 h-dvh max-h-none w-72 max-w-[90vw] bg-background text-foreground backdrop:bg-black/40"
        onClick={(event) => {
          if (event.target === event.currentTarget) drawer.current?.close();
        }}
      >
        <div className="flex h-full flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
          <button
            className="min-h-11 self-end px-4 text-sm"
            onClick={() => drawer.current?.close()}
          >
            {t("common.close")}
          </button>
          {sidebar}
        </div>
      </dialog>
      <main className="flex min-w-0 flex-1 flex-col">
        <ChatHeader
          onOpenSessions={() => drawer.current?.showModal()}
          canSync={!!current && !busy}
          selectedModel={selectedModel}
          isStreaming={isStreaming}
          uploading={uploading}
          fileInputRef={fileInputRef}
          onSyncHistory={() => void history.refetch()}
          onModelChange={setSelectedModel}
          onStreamingChange={setIsStreaming}
          onTriggerUpload={triggerFileUpload}
          onFileUpload={handleFileUpload}
        />
        <div className="min-h-0 flex-1 overflow-hidden">
          {history.isError && !pending ? (
            <div role="alert" className="p-6 text-center">
              {t("chat.history_failed")}
            </div>
          ) : history.isLoading && !pending ? (
            <div className="p-6 text-center">{t("common.loading")}</div>
          ) : (
            <MessageList key={current} messages={messages} streamRef={stream} />
          )}
        </div>
        <ChatInput loading={busy || history.isError} onSend={sendMessage} />
      </main>
    </div>
  );
}
export default AiChat;
