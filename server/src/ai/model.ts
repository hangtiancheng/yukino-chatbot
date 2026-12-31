import { createAgentSession } from "@yukino.js/yukino";
import type { ProviderConfig } from "@yukino.js/yukino/config";
import { ConversationManager } from "@yukino.js/yukino/conversation";
import { createClient, type LLMClient } from "@yukino.js/yukino/llm";
import type { SessionManager } from "@yukino.js/yukino/session";
import { logger } from "../config";
import { buildRagPrompt, retrieveDocuments } from "../rag";
import { getAiConfig } from "./providers";

export enum ModelType {
	OPENAI_MODEL = "openai",
	OPENAI_RAG_MODEL = "openai-rag",
}

export type StreamCallback = (chunk: string) => void;

export interface AiModel {
	response(
		context: SessionManager,
		question: string,
		cb?: StreamCallback,
		signal?: AbortSignal,
	): Promise<string>;
}

const SYSTEM_PROMPT = "You are a helpful conversational assistant.";

// Use a fresh SDK client for the selected protocol. Only the provider's view
// of this turn includes private retrieval results, including continuations.
async function createChatClient(provider: ProviderConfig, prompt?: string) {
	const client: LLMClient = await createClient(provider, SYSTEM_PROMPT);
	const stream = client.stream.bind(client);
	let request:
		| { conversation: Parameters<LLMClient["stream"]>[0]; inputId: string }
		| undefined;
	client.stream = (conversation, ...args) => {
		// Exclude instructions and skill metadata injected from the host HOME.
		const messages = structuredClone(conversation.getSessionMessages());
		const view = new ConversationManager();
		view.appendMessages(messages);
		if (!prompt) return stream(view, ...args);
		const latest = messages[messages.length - 1];
		if (!request && latest?.role === "user" && latest.userInput) {
			request = { conversation, inputId: latest.userInput.id };
		}
		if (request?.conversation !== conversation) return stream(view, ...args);
		const { inputId } = request;
		const index = messages.findIndex(
			(message) => message.userInput?.id === inputId,
		);
		if (index < 0) return stream(view, ...args);

		messages[index].content = prompt;
		return stream(view, ...args);
	};
	return client;
}

async function runChat(
	context: SessionManager,
	question: string,
	cb?: StreamCallback,
	signal?: AbortSignal,
	ragPrompt?: string,
): Promise<string> {
	signal?.throwIfAborted();
	const { chat: provider, preferences } = getAiConfig();
	const session = await createAgentSession({
		sessionManager: context,
		provider,
		client: await createChatClient(provider, ragPrompt),
		trust: "deny",
		onPermissionRequest: async () => "deny",
		systemPrompt: SYSTEM_PROMPT,
		disabled: true,
		tools: [],
		signal,
		persist: false,
		config: {
			...preferences,
			providers: [provider],
			code_mode: { mode: "off", inline_budget: 0 },
			enable_memory: false,
			enable_coordinator_mode: false,
		},
	});
	const cancel = new AbortController();
	const runSignal = signal
		? AbortSignal.any([signal, cancel.signal])
		: cancel.signal;
	let runError: Error | undefined;
	let text = "";
	let bytes = 0;
	const unsubscribe = session.subscribe((event) => {
		if (event.type === "stream_text") {
			if (runSignal.aborted) return;
			bytes += Buffer.byteLength(event.payload.text);
			if (bytes > 512 * 1024) {
				cancel.abort(new Error("Answer too large"));
				return;
			}
			text += event.payload.text;
			try {
				if (!runSignal.aborted) cb?.(event.payload.text);
			} catch (error) {
				cancel.abort(error);
			}
		} else if (event.type === "error") {
			runError = event.payload.error;
		}
	});
	try {
		// Pass slash-prefixed chat as literal text instead of invoking SDK commands.
		const input =
			question.startsWith("/") || !question.trim()
				? { text: "", attachments: [{ type: "text", text: question }] }
				: question;
		const result = await session.prompt(input, { signal: runSignal });
		runSignal.throwIfAborted();
		if (result.status !== "completed" || result.stopReason !== "end_turn") {
			throw (
				runError ??
				new Error(`Yukino chat ${result.status}: ${result.stopReason}`)
			);
		}
		const answer = text || result.text;
		if (!answer.trim()) throw new Error("Model returned an empty answer");
		if (!text) {
			if (Buffer.byteLength(answer) > 512 * 1024)
				throw new Error("Answer too large");
			cb?.(answer);
		}
		return answer;
	} finally {
		unsubscribe();
		await session.dispose().catch((err) => {
			logger.error({ err }, "Dispose Yukino session error");
		});
	}
}

export class OpenAIModel implements AiModel {
	response(
		context: SessionManager,
		question: string,
		cb?: StreamCallback,
		signal?: AbortSignal,
	): Promise<string> {
		return runChat(context, question, cb, signal);
	}
}

export class OpenAIRagModel implements AiModel {
	constructor(private readonly username: string) {}

	async response(
		context: SessionManager,
		question: string,
		cb?: StreamCallback,
		signal?: AbortSignal,
	): Promise<string> {
		const documents = await retrieveDocuments(this.username, question, signal);
		signal?.throwIfAborted();
		if (documents.length === 0) {
			const answer = "No matching documents were found in your knowledge base.";
			cb?.(answer);
			context.append({ role: "user", content: question });
			context.append({ role: "assistant", content: answer });
			return answer;
		}
		const prompt = buildRagPrompt(question, documents);
		return runChat(context, question, cb, signal, prompt);
	}
}
