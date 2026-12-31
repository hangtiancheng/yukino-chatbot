import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { syncBuiltinESMExports } from "node:module";
import os from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { SessionManager } from "@yukino.js/yukino/session";
import { AiAgent } from "../src/ai/agent.ts";
import { OpenAIModel, OpenAIRagModel } from "../src/ai/model.ts";
import { getAiConfig, resolveAiConfig } from "../src/ai/providers.ts";
import { logger } from "../src/config/index.ts";
import { documentDirectory } from "../src/service/file.ts";

interface ChatMessage {
	role?: string;
	content: string;
}

interface ChatRequest {
	model: string;
	messages: ChatMessage[];
	tools?: unknown;
}

interface EmbeddingRequest {
	model: string;
	input: string | string[];
}

const document = "Private reference document";
const summary = "The user said to remember the historic facts.";

test("Yukino chat and LangChain retrieval", async (t) => {
	const directory = await mkdtemp(join(os.tmpdir(), "yukino-chatbot-"));
	const previousCwd = process.cwd();
	const homedir = t.mock.method(os, "homedir", () => directory);
	syncBuiltinESMExports();

	const chatRequests: ChatRequest[] = [];
	const embeddingRequests: EmbeddingRequest[] = [];
	const provider = createServer(async (request, response) => {
		let data = "";
		for await (const chunk of request) data += chunk;
		const payload: unknown = JSON.parse(data);
		if (request.url === "/ali/embeddings") {
			const body = payload as EmbeddingRequest;
			embeddingRequests.push(body);
			const inputs = Array.isArray(body.input) ? body.input : [body.input];
			response.setHeader("Content-Type", "application/json");
			response.end(
				JSON.stringify({
					data: inputs.map((_, index) => ({ index, embedding: [1, 0] })),
				}),
			);
			return;
		}

		const body = payload as ChatRequest;
		chatRequests.push(body);
		const latestMessage = body.messages.at(-1);
		assert.ok(latestMessage);
		const latest = latestMessage.content;
		if (latest === "provider failure") {
			response.writeHead(401, { "Content-Type": "application/json" });
			response.end(JSON.stringify({ error: { message: "mock failure" } }));
			return;
		}
		const isSummary =
			typeof latest === "string" && latest.includes("<summary>");
		const continued =
			(typeof latest === "string" && latest.includes("User Question: /goal")) ||
			JSON.stringify(body).includes("always truncated");
		const content = isSummary
			? `<summary>${summary}</summary>`
			: continued
				? "Part one. "
				: latest === "empty"
					? ""
					: "Part two.";
		response.writeHead(200, { "Content-Type": "text/event-stream" });
		for (const event of [
			{ choices: [{ index: 0, delta: { content }, finish_reason: null }] },
			{
				choices: [
					{ index: 0, delta: {}, finish_reason: continued ? "length" : "stop" },
				],
				usage: { prompt_tokens: 100, completion_tokens: 1 },
			},
		]) {
			response.write(`data: ${JSON.stringify(event)}\n\n`);
		}
		response.end("data: [DONE]\n\n");
	});
	t.after(async () => {
		process.chdir(previousCwd);
		homedir.mock.restore();
		syncBuiltinESMExports();
		provider.closeAllConnections();
		await new Promise((resolve) => provider.close(resolve));
		await rm(directory, { recursive: true, force: true });
	});
	provider.listen(0, "127.0.0.1");
	await once(provider, "listening");
	const address = provider.address();
	assert.ok(address !== null && typeof address === "object");
	const baseURL = `http://127.0.0.1:${address.port}`;
	const options = {
		protocol: "openai-compat",
		api_key: "mock",
		reasoning: false,
	};
	const path = join(directory, "chatbot.yaml");
	const settings = {
		YUKINO_CONFIG_PATH: path,
		YUKINO_AI_PROVIDER: "fixture-chat",
		YUKINO_EMBEDDING_PROVIDER: "fixture-vector",
	};
	for (const key of [...Object.keys(settings), "YUKINO_EMBEDDING_MODEL"]) {
		const previous = process.env[key];
		delete process.env[key];
		t.after(() => {
			if (previous === undefined) delete process.env[key];
			else process.env[key] = previous;
		});
	}
	Object.assign(process.env, settings);
	await writeFile(
		path,
		JSON.stringify({
			default_provider: 1,
			auto_retry: false,
			code_mode: { mode: "only" },
			enable_memory: true,
			enable_coordinator_mode: true,
			providers: [
				{
					...options,
					name: "fixture-chat",
					base_url: `${baseURL}/ds`,
					model: "mock-chat",
					context_window: 32000,
					max_output_tokens: 4096,
				},
				{
					...options,
					name: "fixture-vector",
					base_url: `${baseURL}/ali`,
					model: "mock-embedding",
				},
			],
		}),
	);
	await mkdir(join(directory, documentDirectory("reader")), {
		recursive: true,
	});
	await writeFile(
		join(directory, documentDirectory("reader"), "reference.txt"),
		document,
	);
	process.chdir(directory);
	await writeFile(join(directory, "AGENTS.md"), "PRIVATE_HOST_INSTRUCTIONS");

	await t.test(
		"resolves roles from one startup snapshot and validates explicit bindings",
		async () => {
			assert.equal(
				resolveAiConfig({ YUKINO_CONFIG_PATH: path }).chat.name,
				"fixture-vector",
			);
			assert.throws(
				() => resolveAiConfig({ ...settings, YUKINO_AI_PROVIDER: "missing" }),
				/provider/,
			);
			assert.throws(
				() =>
					resolveAiConfig({
						...settings,
						YUKINO_EMBEDDING_PROVIDER: "fixture-chat",
					}),
				/EMBEDDING_MODEL/,
			);
			assert.throws(
				() =>
					resolveAiConfig({
						YUKINO_CONFIG_PATH: path,
						YUKINO_EMBEDDING_MODEL: "orphan",
					}),
				/EMBEDDING_PROVIDER/,
			);
			const shared = resolveAiConfig({
				...settings,
				YUKINO_EMBEDDING_PROVIDER: "fixture-chat",
				YUKINO_EMBEDDING_MODEL: "vector-v2",
			});
			assert.equal(shared.embeddings?.model, "vector-v2");
			const config = getAiConfig();
			assert.deepEqual(config.preferences, {
				auto_compaction: true,
				auto_retry: false,
			});
			assert.equal(config.embeddings?.model, "mock-embedding");
			await writeFile(path, "invalid: true");
			assert.equal(getAiConfig(), config);
		},
	);
	await t.test(
		"RAG excerpts survive continuation while history retains the original input",
		async () => {
			const context = SessionManager.create(directory, { persist: false });
			const model = new OpenAIRagModel("reader");
			const chunks: string[] = [];
			const answer = await model.response(context, "/goal literal", (chunk) =>
				chunks.push(chunk),
			);
			assert.equal(answer, "Part one. Part two.");
			assert.equal(chunks.join(""), answer);
			assert.equal(chatRequests.length, 2);
			for (const request of chatRequests) {
				assert.equal(request.model, "mock-chat");
				assert.match(
					JSON.stringify(request.messages),
					/Private reference document/,
				);
				assert.equal(request.tools, undefined);
				assert.doesNotMatch(
					JSON.stringify(request.messages),
					/PRIVATE_HOST_INSTRUCTIONS/,
				);
			}
			assert.equal(embeddingRequests.length, 2);
			for (const request of embeddingRequests) {
				assert.equal(request.model, "mock-embedding");
			}
			assert.doesNotMatch(
				JSON.stringify(context.getMessages()),
				/Private reference document/,
			);
			assert.match(JSON.stringify(context.getMessages()), /\/goal literal/);

			await new OpenAIModel().response(context, "follow up");
			const lastChatRequest = chatRequests.at(-1);
			assert.ok(lastChatRequest);
			assert.doesNotMatch(
				JSON.stringify(lastChatRequest.messages),
				/Private reference document/,
			);
		},
	);

	await t.test(
		"rejects a failed sink, empty content and exhausted output recovery",
		async () => {
			const model = new OpenAIModel();
			const fresh = () => SessionManager.create(directory, { persist: false });
			await assert.rejects(
				model.response(fresh(), "disconnected", () => {
					throw new Error("closed");
				}),
				/closed/,
			);
			await assert.rejects(model.response(fresh(), "empty"), /empty/);
			await assert.rejects(
				model.response(fresh(), "always truncated"),
				/max_tokens/,
			);
		},
	);
	await t.test(
		"does not send an ungrounded question when no documents exist",
		async () => {
			const before = chatRequests.length;
			const agent = new AiAgent(
				new OpenAIRagModel("empty-collection"),
				"empty-session",
			);
			const reply = await agent.response(
				"empty-collection",
				"Any matching document?",
			);
			assert.match(reply.content, /No matching documents/);
			assert.equal(chatRequests.length, before);
		},
	);
	await t.test(
		"compaction excludes RAG excerpts and survives a failed request",
		async (t) => {
			// This test exercises the agent without a MySQL connection.
			t.mock.method(logger, "error", () => {});
			const agent = new AiAgent(new OpenAIRagModel("reader"), "conversation");
			for (let index = 0; index < 10; index++) {
				agent.addMessage(
					`Question ${index} ${"q".repeat(5000)}`,
					"reader",
					true,
				);
				agent.addMessage(
					`Answer ${index} ${"a".repeat(5000)}`,
					"reader",
					false,
				);
			}
			const firstRequest = chatRequests.length;
			await agent.response("reader", "first new question");
			const [compact, chat] = chatRequests.slice(firstRequest);
			const compactLatest = compact.messages.at(-1);
			assert.ok(compactLatest);
			assert.match(compactLatest.content, /<summary>/);
			assert.ok(!JSON.stringify(compact.messages).includes(document));
			assert.ok(JSON.stringify(chat.messages).includes(document));
			assert.ok(chat.messages.some(({ content }) => content.includes(summary)));
			assert.equal(agent.getMessages().length, 22);

			agent.setModel(new OpenAIModel());
			await assert.rejects(
				agent.response("reader", "provider failure"),
				/mock failure/,
			);
			const requestCount = chatRequests.length;
			await agent.response("reader", "next question");
			const requests = chatRequests.slice(requestCount);
			assert.equal(requests.length, 1);
			const messages = requests[0].messages;
			assert.ok(messages.some(({ content }) => content.includes(summary)));
			assert.equal(
				messages.filter(({ content }) => content === "provider failure").length,
				1,
			);
			assert.equal(agent.getMessages().length, 25);
		},
	);
});
