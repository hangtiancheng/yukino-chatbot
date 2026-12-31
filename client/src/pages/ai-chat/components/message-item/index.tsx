import type { Message } from "@/types";
import { Sparkles, User } from "lucide-react";
import { memo, type RefObject } from "react";
import { useTranslation } from "react-i18next";

import Markdown from "@/components/markdown";
import { cn } from "@/lib/utils";
import StreamingMarkdown from "../streaming-markdown";

interface Props {
  message: Message;
  streamRef: RefObject<string>;
}

const MessageItem = memo(function MessageItem({ message, streamRef }: Props) {
  const { t } = useTranslation();
  const isUser = message.role === "user";

  return (
    <div className={cn("flex gap-2 sm:gap-4", isUser && "flex-row-reverse")}>
      <div
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-full",
          isUser ? "bg-primary" : "bg-primary/10",
        )}
      >
        {isUser ? (
          <User className="size-5 text-primary-foreground" />
        ) : (
          <Sparkles className="size-5 text-primary" />
        )}
      </div>

      <div className={cn("min-w-0 flex-1", isUser && "text-right")}>
        <div className="mb-1 flex items-center gap-2">
          <span
            className={cn(
              "text-sm font-medium",
              isUser ? "ml-auto text-primary" : "text-foreground",
            )}
          >
            {isUser ? t("chat.you") : t("chat.ai")}
          </span>

          {message.status === "thinking" && (
            <span className="text-xs text-primary">{t("chat.thinking")}</span>
          )}
        </div>
        <div
          className={cn(
            "inline-block max-w-full overflow-x-auto rounded-2xl px-3 py-3 wrap-anywhere sm:px-4",
            isUser
              ? "bg-primary text-left text-primary-foreground"
              : "bg-muted text-foreground",
          )}
        >
          {isUser ? (
            <span className="whitespace-pre-wrap">{message.content}</span>
          ) : message.status === "thinking" ? (
            <div className="flex items-center gap-1.5 py-1">
              <span className="size-2 animate-bounce rounded-full bg-muted-foreground/40 [animation-delay:-0.3s]" />
              <span className="size-2 animate-bounce rounded-full bg-muted-foreground/40 [animation-delay:-0.15s]" />
              <span className="size-2 animate-bounce rounded-full bg-muted-foreground/20" />
            </div>
          ) : message.status === "streaming" ? (
            <StreamingMarkdown sourceRef={streamRef} />
          ) : (
            <Markdown>{message.content}</Markdown>
          )}
        </div>
      </div>
    </div>
  );
});

export default MessageItem;
