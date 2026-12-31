import { createHash, randomUUID } from "node:crypto";
import { mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Message as ContextMessage } from "@yukino.js/yukino/conversation";
import { SessionManager } from "@yukino.js/yukino/session";
import { AiAgent } from "../ai/agent";
import { createAiModel } from "../ai/factory";
import type { ModelType } from "../ai/model";
import { Code } from "../code";
import { logger } from "../config";
import { getMessageBySessionId } from "../dao/message";
import { getSessionById, getSessionByUsername } from "../dao/session";
import { getDb } from "../db/mysql";
import type { History } from "../model/message";

function newSessionId(username: string, requestId?: string) {
	const hash = createHash("sha256")
		.update(JSON.stringify([username, requestId]))
		.digest("hex");
	const id = requestId
		? [
				hash.slice(0, 8),
				hash.slice(8, 12),
				`8${hash.slice(13, 16)}`,
				`a${hash.slice(17, 20)}`,
				hash.slice(20, 32),
			].join("-")
		: randomUUID();
	return id;
}

// A transaction owns the session row from restore through commit, including across replicas.
const requests = new Map<string, number>();
const bySession = new Map<string, number>();
let active = 0;
export interface Turn {
	username: string;
	question: string;
	model_type: ModelType;
	session_id?: string;
	request_id?: string;
	signal: AbortSignal;
	onSession?: (id: string) => void;
	onText?: (text: string) => void;
}
interface Result {
	code: Code;
	session_id?: string;
	answer?: string;
}

async function turn(input: Turn): Promise<Result> {
	const {
		username,
		question,
		model_type: modelType,
		request_id: requestId,
		signal,
	} = input;
	const id = input.session_id ?? newSessionId(username, requestId);
	const count = requests.get(username) ?? 0;
	if (count >= 8 || active >= 64 || (bySession.get(id) ?? 0) >= 4)
		return { code: Code.TooManyRequests };
	active++;
	bySession.set(id, (bySession.get(id) ?? 0) + 1);
	requests.set(username, count + 1);
	let cwd: string | undefined;
	try {
		signal.throwIfAborted();
		return await getDb().transaction(async (trx): Promise<Result> => {
			if (!input.session_id) {
				await trx("sessions")
					.insert({
						id,
						username,
						title: Array.from(question).slice(0, 128).join(""),
					})
					.onConflict("id")
					.merge(["id"]);
			}
			const owner = await trx("sessions")
				.where({ id, username })
				.forUpdate()
				.first();
			if (!owner || owner.username !== username || owner.id !== id)
				return { code: Code.RecordNotFound };
			signal.throwIfAborted();
			if (!input.session_id) input.onSession?.(id);
			const key = { session_id: id };
			const request = { ...key, request_id: requestId ?? randomUUID() };
			const fingerprint = createHash("sha256")
				.update(JSON.stringify([modelType, question]))
				.digest("hex");
			if (requestId) {
				const cached = await trx("chat_requests").where(request).first();
				if (cached) {
					if (cached.fingerprint !== fingerprint)
						return { code: Code.ParamsInvalid };
					if (cached.answer === null) return { ...key, code: Code.ModelError };
					signal.throwIfAborted();
					input.onText?.(cached.answer);
					return { ...key, answer: cached.answer, code: Code.OK };
				}
			}
			signal.throwIfAborted();
			cwd = await mkdtemp(join(tmpdir(), "yukino-chatbot-"));
			const context = SessionManager.create(await realpath(cwd), {
				persist: false,
			});
			const stored = await trx("chat_contexts").where(key).first();
			if (stored) {
				const raw = JSON.parse(stored.snapshot);
				const saved: ContextMessage[] =
					raw?.version === 1 ? raw.messages : undefined;
				if (
					!Array.isArray(saved) ||
					saved.some(
						(m) =>
							!m ||
							!["system", "user", "assistant"].includes(m.role) ||
							(typeof m.content !== "string" && !Array.isArray(m.content)),
					)
				)
					throw new Error("Invalid chat snapshot");
				for (const message of saved) context.append(message);
			} else if (input.session_id) {
				throw new Error("Missing chat context");
			}
			signal.throwIfAborted();
			const agent = new AiAgent(
				createAiModel(modelType, username),
				id,
				context,
			);
			let answer: string | undefined;
			try {
				answer = (
					await agent.responseStream(username, question, input.onText, signal)
				).content;
			} catch {
				signal.throwIfAborted();
				logger.warn("Chat model or response stream failed");
			}
			signal.throwIfAborted();
			const messages = agent.getMessages();
			if (messages.length !== (answer === undefined ? 1 : 2))
				throw new Error("Incomplete chat transaction");
			await trx("messages").insert(messages);
			if (requestId)
				await trx("chat_requests").insert({
					...request,
					fingerprint,
					answer: answer ?? null,
				});
			const snapshot = JSON.stringify({
				version: 1,
				messages: context.getMessages(),
			});
			if (Buffer.byteLength(snapshot) > 8 * 1024 * 1024)
				throw new Error("Chat snapshot exceeds 8 MiB");
			await trx("chat_contexts")
				.insert({ ...key, snapshot })
				.onConflict("session_id")
				.merge({ snapshot });
			signal.throwIfAborted();
			await trx("sessions").where({ id }).update({ updated_at: trx.fn.now() });
			signal.throwIfAborted();
			return {
				...key,
				answer,
				code: answer === undefined ? Code.ModelError : Code.OK,
			};
		});
	} catch {
		logger.warn({ aborted: signal.aborted }, "Chat request did not commit");
		return { code: Code.ServerError };
	} finally {
		active--;
		const queued = (bySession.get(id) ?? 1) - 1;
		if (queued) bySession.set(id, queued);
		else bySession.delete(id);
		const remaining = (requests.get(username) ?? 1) - 1;
		if (remaining) requests.set(username, remaining);
		else requests.delete(username);
		if (cwd)
			await rm(cwd, { force: true, recursive: true }).catch(() =>
				logger.warn("Chat directory cleanup failed"),
			);
	}
}

async function getChatHistoryList(
	username: string,
	id: string,
): Promise<[History[], Code]> {
	const session = await getSessionById(id, username);
	if (!session) return [[], Code.RecordNotFound];
	return [
		(await getMessageBySessionId(id, username)).map((m) => ({
			is_user: !!m.is_user,
			content: m.content,
		})),
		Code.OK,
	];
}
export default {
	getSessionsByUsername: getSessionByUsername,
	turn,
	getChatHistoryList,
};
