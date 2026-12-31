import { SessionManager } from "@yukino.js/yukino/session";
import type { Message } from "../model/message";
import type { AiModel, StreamCallback } from "./model";

export class AiAgent {
	private messages: Message[] = [];
	private context?: SessionManager;
	private pending = Promise.resolve();
	private model: AiModel;
	readonly sessionId: string;

	constructor(model: AiModel, sessionId: string, context?: SessionManager) {
		this.model = model;
		this.sessionId = sessionId;
		this.context = context;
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
		cb?: StreamCallback,
		signal?: AbortSignal,
	): Promise<Message> {
		return this.runTurn(username, userMessage, cb, signal);
	}

	private runTurn(
		username: string,
		userMessage: string,
		cb?: StreamCallback,
		signal?: AbortSignal,
	): Promise<Message> {
		const model = this.model;
		const turn = this.pending.then(async () => {
			signal?.throwIfAborted();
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
			this.addMessage(userMessage, username, true);
			let content: string;
			try {
				content = await model.response(context, userMessage, cb, signal);
			} catch (err) {
				context.selectActiveLeaf(previousLeaf);
				if (signal?.aborted) {
					this.messages.pop();
					throw err;
				}
				context.append({ role: "user", content: userMessage });
				throw err;
			}
			return this.addMessage(content, username, false);
		});
		this.pending = turn.then(
			() => undefined,
			() => undefined,
		);
		return turn;
	}

	addMessage(content: string, username: string, isUser: boolean): Message {
		const msg: Message = {
			session_id: this.sessionId,
			content,
			username,
			is_user: isUser,
		};
		this.messages.push(msg);
		return msg;
	}

	getMessages(): Message[] {
		return [...this.messages];
	}
}
