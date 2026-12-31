import { useState, useRef, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Send } from "lucide-react";

import { Button } from "@/components/ui/button";

interface Props {
  loading: boolean;
  onSend: (message: string) => Promise<boolean>;
}

function ChatInput({ loading, onSend }: Props) {
  const { t } = useTranslation();
  const [inputMessage, setInputMessage] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (matchMedia("(pointer: fine)").matches) textareaRef.current?.focus();
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      e.key === "Enter" &&
      !e.shiftKey &&
      !e.nativeEvent.isComposing &&
      e.keyCode !== 229
    ) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleSend = async () => {
    if (!inputMessage.trim() || loading) return;
    const question = inputMessage;
    setInputMessage("");
    if (!(await onSend(question.trim()))) setInputMessage(question);
    if (matchMedia("(pointer: fine)").matches)
      requestAnimationFrame(() => textareaRef.current?.focus());
  };

  return (
    <div className="border-t bg-background p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:p-4">
      <div className="mx-auto max-w-3xl">
        <div className="relative flex items-center rounded-3xl border border-transparent bg-muted transition-all focus-within:border-primary focus-within:bg-background">
          <textarea
            ref={textareaRef}
            value={inputMessage}
            onChange={(e) => setInputMessage(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={t("chat.input_placeholder")}
            disabled={loading}
            aria-label={t("chat.input_placeholder")}
            maxLength={32000}
            rows={1}
            className="field-sizing-content max-h-[min(30dvh,8rem)] min-w-0 flex-1 resize-none bg-transparent px-6 py-3 placeholder:text-muted-foreground focus:outline-none disabled:opacity-50"
          />
          <Button
            size="icon"
            onClick={handleSend}
            disabled={inputMessage.trim().length === 0 || loading}
            className="mr-2 size-10 press-feedback rounded-full"
            aria-label={t("chat.send")}
          >
            <Send />
          </Button>
        </div>
        <p className="mt-2 hidden text-center text-xs text-muted-foreground sm:block">
          {t("chat.send_hint")}
        </p>
      </div>
    </div>
  );
}

export default ChatInput;
