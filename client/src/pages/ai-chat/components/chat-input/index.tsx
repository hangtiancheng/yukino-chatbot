import { useState, useRef, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Send } from "lucide-react";

import { Button } from "@/components/ui/button";

interface Props {
  loading: boolean;
  onSend: (message: string) => void;
}

function ChatInput({ loading, onSend }: Props) {
  const { t } = useTranslation();
  const [inputMessage, setInputMessage] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleSend = () => {
    if (!inputMessage.trim() || loading) return;
    onSend(inputMessage);
    setInputMessage("");
  };

  return (
    <div className="border-t bg-background p-4">
      <div className="mx-auto max-w-3xl">
        <div className="relative flex items-center rounded-full border border-transparent bg-muted transition-all focus-within:border-primary focus-within:bg-background">
          <textarea
            ref={textareaRef}
            value={inputMessage}
            onChange={(e) => setInputMessage(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={t("chat.input_placeholder")}
            disabled={loading}
            rows={1}
            className="max-h-30 flex-1 resize-none bg-transparent px-6 py-3 placeholder:text-muted-foreground focus:outline-none disabled:opacity-50"
          />
          <Button
            size="icon"
            onClick={handleSend}
            disabled={inputMessage.trim().length === 0 || loading}
            className="mr-2 size-10 press-feedback rounded-full"
            aria-label={t("chat.send_hint")}
          >
            <Send />
          </Button>
        </div>
        <p className="mt-2 text-center text-xs text-muted-foreground">
          {t("chat.send_hint")}
        </p>
      </div>
    </div>
  );
}

export default ChatInput;
