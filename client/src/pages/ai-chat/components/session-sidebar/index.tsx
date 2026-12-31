import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import type { Session } from "@/types";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface Props {
  disabled: boolean;
  error: boolean;
  onRetry: () => void;
  sessions: Session[];
  currentSessionId: string | null;
  onCreateNewSession: () => void;
  onSwitch: (sessionId: string) => void;
}

function SessionSidebar({
  disabled,
  error,
  onRetry,
  sessions,
  currentSessionId,
  onCreateNewSession,
  onSwitch,
}: Props) {
  const { t } = useTranslation();

  return (
    <aside className="flex min-h-0 w-full flex-1 flex-col border-r bg-background lg:w-72">
      <div className="border-b p-4">
        <Button
          variant="outline"
          disabled={disabled}
          onClick={onCreateNewSession}
          className="h-10 w-full press-feedback rounded-full shadow-sm"
        >
          <Plus data-icon="inline-start" className="text-primary" />
          {t("chat.new_chat")}
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="p-2">
          {error && (
            <button className="w-full p-3 text-sm" onClick={onRetry}>
              {t("chat.history_failed")} · {t("common.retry")}
            </button>
          )}
          {sessions.map((session) => (
            <button
              key={session.id}
              disabled={disabled}
              title={session.name}
              aria-current={currentSessionId === session.id}
              onClick={() => onSwitch(session.id)}
              className={cn(
                "mb-1 w-full truncate rounded-full px-4 py-3 text-left text-sm transition-colors disabled:opacity-60",
                currentSessionId === session.id
                  ? "bg-primary/10 font-medium text-primary"
                  : "hover:bg-accent",
              )}
            >
              {session.name}
            </button>
          ))}
        </div>
      </div>
    </aside>
  );
}

export default SessionSidebar;
