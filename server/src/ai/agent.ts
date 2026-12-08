import { SessionManager } from "@yukino.js/yukino/sdk";
import { logger } from "../config";
import { saveMessage } from "../db/cache";
import type { Message } from "../model/message";
import type { AiModel, StreamCallback } from "./model";

export class AiAgent {
	private messages: Message[] = [];
	private context?: SessionManager;
	private pending = Promise.resolve();
	private model: AiModel;
	public sessionId: string;

	constructor(model: AiModel, sessionId: string) {
		this.model = model;
		this.sessionId = sessionId;
	}

	getModelType(): string {
		return this.model.getModelType();
	}

	setModel(model: AiModel) {
		this.model = model;
	}

	response(username: string, userMessage: string): Promise<Message> {
		return this.runTurn(username, userMessage);
	}

	responseStream(
		username: string,
		userMessage: string,
		cb: StreamCallback,
	): Promise<Message> {
		return this.runTurn(username, userMessage, cb);
	}

	private runTurn(
		username: string,
		userMessage: string,
		cb?: StreamCallback,
	): Promise<Message> {
		const model = this.model;
		const turn = this.pending.then(async () => {
			if (!this.context) {
				const context = SessionManager.create(process.cwd(), {
					persist: false,
				});
				for (const message of this.messages) {
					context.append({
						role: message.is_user ? "user" : "assistant",
						content: message.content,
					});
				}
				this.context = context;
			}

			const context = this.context;
			const previousLeaf = context.leafId;
			this.addMessage(userMessage, username, true, true);
			let content: string;
			try {
				content = await model.response(context, userMessage, cb);
			} catch (err) {
				context.selectActiveLeaf(previousLeaf);
				context.append({ role: "user", content: userMessage });
				throw err;
			}
			return this.addMessage(content, username, false, true);
		});
		this.pending = turn.then(
			() => undefined,
			() => undefined,
		);
		return turn;
	}

	addMessage(
		content: string,
		username: string,
		isUser: boolean,
		shouldSave: boolean,
	): Message {
		const msg: Message = {
			session_id: this.sessionId,
			content,
			username,
			is_user: isUser,
		};
		this.messages.push(msg);
		if (shouldSave) {
			saveMessage(this.sessionId, content, username, isUser).catch((err) => {
				logger.error({ err }, "Save message error");
			});
		}
		return msg;
	}

	getMessages(): Message[] {
		return [...this.messages];
	}
}
