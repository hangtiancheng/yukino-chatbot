import { useRef, useEffect, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Sparkles } from "lucide-react";
import type { Message } from "@/types";
import MessageItem from "../message-item";

interface Props {
  messages: Message[];
  streamRef: RefObject<string>;
}

const NEAR_BOTTOM_THRESHOLD = 80;

function MessageList({ messages, streamRef }: Props) {
  "use no memo";
  const { t } = useTranslation();
  const parentRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef(true);

  const virtualizer = useVirtualizer({
    count: messages.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 120,
    overscan: 5,
  });

  const handleScroll = () => {
    const el = parentRef.current;
    if (!el) return;
    isNearBottomRef.current =
      el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_THRESHOLD;
  };

  const sending = !!messages.at(-1)?.status;
  const lastMessageRole = messages[messages.length - 1]?.role;
  useEffect(() => {
    if (messages.length === 0) return;
    if (lastMessageRole === "user" || sending || isNearBottomRef.current) {
      virtualizer.scrollToIndex(messages.length - 1, { align: "end" });
    }
  }, [messages.length, lastMessageRole, sending, virtualizer]);

  useEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    const observer = new ResizeObserver(() => {
      if (isNearBottomRef.current && messages.length > 0) {
        virtualizer.scrollToIndex(messages.length - 1, { align: "end" });
      }
    });
    observer.observe(body);
    return () => observer.disconnect();
  }, [messages.length, virtualizer]);

  if (messages.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center">
        <div className="mb-6 flex size-20 items-center justify-center rounded-full bg-primary/10">
          <Sparkles className="size-10 text-primary" />
        </div>
        <h2 className="mb-3 text-2xl font-normal">{t("chat.empty_title")}</h2>
        <p className="max-w-md text-muted-foreground">{t("chat.empty_desc")}</p>
      </div>
    );
  }

  return (
    <div
      ref={parentRef}
      onScroll={handleScroll}
      className="h-full overflow-x-hidden overflow-y-auto overscroll-contain"
    >
      <div
        ref={bodyRef}
        className="relative w-full"
        style={{
          height: `${virtualizer.getTotalSize()}px`,
        }}
      >
        {virtualizer.getVirtualItems().map((virtualRow) => (
          <div
            key={virtualRow.key}
            ref={virtualizer.measureElement}
            data-index={virtualRow.index}
            className="absolute top-0 left-0 w-full"
            style={{
              transform: `translateY(${virtualRow.start}px)`,
            }}
          >
            <div className="mx-auto max-w-3xl px-2 pt-3 pb-3 sm:px-4">
              <MessageItem
                message={messages[virtualRow.index]}
                streamRef={streamRef}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default MessageList;
