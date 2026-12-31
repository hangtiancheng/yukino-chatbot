export interface Message {
  role: "user" | "ai";
  content: string;
  status?: "thinking" | "streaming" | "done" | "error";
}

export interface Session {
  id: string;
  name: string;
}

export interface BaseResponse {
  code: number;
  message?: string;
}

export interface SessionsResponse extends BaseResponse {
  sessions?: {
    id: string;
    title: string;
  }[];
}

export interface HistoryResponse extends BaseResponse {
  history: {
    is_user: boolean;
    content: string;
  }[];
}

export interface ChatResponse extends BaseResponse {
  session_id?: string;
  answer?: string;
}

export const MODELS = {
  OPENAI_MODEL: "openai",
  OPENAI_RAG_MODEL: "openai-rag",
} as const;

export type ModelType = (typeof MODELS)[keyof typeof MODELS];
