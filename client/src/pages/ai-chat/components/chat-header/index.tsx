import SettingsBar from "@/components/settings-bar";
import { MODELS, type ModelType } from "@/types";
import { ArrowLeft, Paperclip, RefreshCw, PanelLeft } from "lucide-react";
import type { ChangeEvent, RefObject } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface Props {
  canSync: boolean;
  onOpenSessions: () => void;
  selectedModel: ModelType;
  isStreaming: boolean;
  uploading: boolean;
  fileInputRef: RefObject<HTMLInputElement | null>;
  onSyncHistory: () => void;
  onModelChange: (value: ModelType) => void;
  onStreamingChange: (value: boolean) => void;
  onTriggerUpload: () => void;
  onFileUpload: (e: ChangeEvent<HTMLInputElement>) => void;
}

function ChatHeader({ fileInputRef, onFileUpload, ...props }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <header className="flex flex-wrap items-center gap-x-1 border-b px-2 py-1 sm:gap-x-2 sm:px-4 lg:py-3">
      <Button
        variant="ghost"
        size="icon"
        className="size-11 lg:hidden"
        aria-label={t("chat.sessions")}
        onClick={props.onOpenSessions}
      >
        <PanelLeft />
      </Button>
      <Button
        variant="ghost"
        className="size-11 sm:w-auto"
        onClick={() => navigate("/menu")}
      >
        <ArrowLeft />
        <span className="sr-only xl:not-sr-only">{t("common.back")}</span>
      </Button>
      <Button
        variant="ghost"
        className="size-11 sm:w-auto"
        onClick={props.onSyncHistory}
        disabled={!props.canSync}
      >
        <RefreshCw />
        <span className="sr-only xl:not-sr-only">{t("chat.sync_history")}</span>
      </Button>
      <div className="order-last flex w-full items-center justify-between gap-2 px-2 sm:order-none sm:w-auto sm:gap-4">
        <Select
          value={props.selectedModel}
          onValueChange={(value) => {
            if (
              value === MODELS.OPENAI_MODEL ||
              value === MODELS.OPENAI_RAG_MODEL
            )
              props.onModelChange(value);
          }}
        >
          <SelectTrigger aria-label={t("chat.model")} className="min-h-10 w-36">
            <SelectValue>
              {props.selectedModel === MODELS.OPENAI_RAG_MODEL
                ? t("chat.openai_rag")
                : t("chat.openai")}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value={MODELS.OPENAI_MODEL}>
                {t("chat.openai")}
              </SelectItem>
              <SelectItem value={MODELS.OPENAI_RAG_MODEL}>
                {t("chat.openai_rag")}
              </SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>
        <Label className="min-h-11 cursor-pointer font-normal">
          <Checkbox
            checked={props.isStreaming}
            onCheckedChange={props.onStreamingChange}
          />
          {t("chat.streaming")}
        </Label>
      </div>
      <Button
        variant="ghost"
        className="ml-auto size-11 sm:w-auto"
        onClick={props.onTriggerUpload}
        disabled={props.uploading}
      >
        <Paperclip />
        <span className="sr-only xl:not-sr-only">{t("chat.upload_doc")}</span>
      </Button>
      <input
        ref={fileInputRef}
        type="file"
        accept=".md,.txt,.json"
        className="hidden"
        onChange={onFileUpload}
      />
      <SettingsBar />
    </header>
  );
}
export default ChatHeader;
