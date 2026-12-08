import { OpenAICompatClient } from "@yukino.js/yukino";
import {
	createAgentSession,
	type ProviderConfig,
	type SessionManager,
} from "@yukino.js/yukino/sdk";
import { logger } from "../config";
import { buildRagPrompt, retrieveDocuments } from "../rag";
import { getYukinoProvider } from "./providers";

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
	): Promise<string>;
	getModelType(): ModelType;
}

const SYSTEM_PROMPT = "You are a helpful conversational assistant.";

type ChatConversation = Parameters<OpenAICompatClient["stream"]>[0];

class RagChatClient extends OpenAICompatClient {
	private request?: { conversation: ChatConversation; inputId: string };

	constructor(
		provider: ProviderConfig,
		private readonly ragPrompt: string,
	) {
		super(provider, SYSTEM_PROMPT);
	}

	override stream(...args: Parameters<OpenAICompatClient["stream"]>) {
		const [conversation, tools, signal, options] = args;
		const messages = conversation.getMessages();
		const latest = messages[messages.length - 1];
		if (!this.request && latest?.role === "user" && latest.userInput) {
			this.request = { conversation, inputId: latest.userInput.id };
		}
		if (this.request?.conversation !== conversation) {
			return super.stream(...args);
		}

		const inputId = this.request.inputId;
		const index = messages.findIndex(
			(message) => message.userInput?.id === inputId,
		);
		if (index < 0) return super.stream(...args);

		// Augment the provider request without recording document excerpts in history.
		const augmented = conversation.fork();
		augmented.getMessages()[index].content = this.ragPrompt;
		return super.stream(augmented, tools, signal, options);
	}
}

async function runChat(
	context: SessionManager,
	question: string,
	cb?: StreamCallback,
	ragPrompt?: string,
): Promise<string> {
	const provider = getYukinoProvider("ds-openai");
	if (provider.protocol !== "openai-compat") {
		throw new Error(
			"The ds-openai provider must use the openai-compat protocol",
		);
	}
	const { session } = await createAgentSession({
		sessionManager: context,
		provider,
		client:
			ragPrompt === undefined
				? undefined
				: new RagChatClient(provider, ragPrompt),
		systemPrompt: SYSTEM_PROMPT,
		disabled: true,
		tools: [],
		config: { auto_compaction: true },
	});
	let runError: Error | undefined;
	let text = "";
	const unsubscribe = session.subscribe((event) => {
		if (event.type === "stream_text") {
			text += event.payload.text;
			cb?.(event.payload.text);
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
		const result = await session.prompt(input);
		if (result.status !== "completed") {
			throw (
				runError ??
				new Error(`Yukino chat ${result.status}: ${result.stopReason}`)
			);
		}
		return text || result.text;
	} finally {
		unsubscribe();
		await session.dispose().catch((err) => {
			logger.error({ err }, "Dispose Yukino session error");
		});
	}
}

export class OpenAIModel implements AiModel {
	getModelType(): ModelType {
		return ModelType.OPENAI_MODEL;
	}

	response(
		context: SessionManager,
		question: string,
		cb?: StreamCallback,
	): Promise<string> {
		return runChat(context, question, cb);
	}
}

export class OpenAIRagModel implements AiModel {
	constructor(private readonly username: string) {}

	getModelType(): ModelType {
		return ModelType.OPENAI_RAG_MODEL;
	}

	async response(
		context: SessionManager,
		question: string,
		cb?: StreamCallback,
	): Promise<string> {
		const documents = await retrieveDocuments(this.username, question).catch(
			(err) => {
				logger.warn({ err }, "Retrieve documents error");
				return [];
			},
		);
		const prompt =
			documents.length > 0 ? buildRagPrompt(question, documents) : undefined;
		return runChat(context, question, cb, prompt);
	}
}
