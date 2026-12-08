import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { syncBuiltinESMExports } from "node:module";
import os from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { SessionManager } from "@yukino.js/yukino/sdk";
import { AiAgent } from "../src/ai/agent.ts";
import { OpenAIModel, OpenAIRagModel } from "../src/ai/model.ts";
import { logger } from "../src/config/index.ts";

const document = "Private reference document";
const summary = "The user said to remember the historic facts.";

test("Yukino chat and LangChain retrieval", async (t) => {
	const directory = await mkdtemp(join(os.tmpdir(), "yukino-chatbot-"));
	const previousCwd = process.cwd();
	const homedir = t.mock.method(os, "homedir", () => directory);
	syncBuiltinESMExports();

	const chatRequests = [];
	const embeddingRequests = [];
	const provider = createServer(async (request, response) => {
		let data = "";
		for await (const chunk of request) data += chunk;
		const body = JSON.parse(data);
		if (request.url === "/ali/embeddings") {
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

		chatRequests.push(body);
		const latest = body.messages.at(-1).content;
		if (latest === "provider failure") {
			response.writeHead(401, { "Content-Type": "application/json" });
			response.end(JSON.stringify({ error: { message: "mock failure" } }));
			return;
		}
		const isSummary =
			typeof latest === "string" && latest.includes("<summary>");
		const continued =
			typeof latest === "string" && latest.includes("User Question: /goal");
		const content = isSummary
			? `<summary>${summary}</summary>`
			: continued
				? "Part one. "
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
	const baseURL = `http://127.0.0.1:${provider.address().port}`;
	const options = {
		protocol: "openai-compat",
		api_key: "mock",
		reasoning: false,
	};
	await mkdir(join(directory, ".yukino"));
	await writeFile(
		join(directory, ".yukino", "config.yaml"),
		JSON.stringify({
			providers: [
				{
					...options,
					name: "ds-openai",
					base_url: `${baseURL}/ds`,
					model: "mock-chat",
					context_window: 32000,
					max_output_tokens: 4096,
				},
				{
					...options,
					name: "ali-openai",
					base_url: `${baseURL}/ali`,
					model: "mock-ali-chat",
				},
			],
		}),
	);
	await mkdir(join(directory, "uploads", "reader"), { recursive: true });
	await writeFile(
		join(directory, "uploads", "reader", "reference.txt"),
		document,
	);
	process.chdir(directory);

	await t.test(
		"RAG excerpts survive continuation while history retains the original input",
		async () => {
			const context = SessionManager.create(directory, { persist: false });
			const model = new OpenAIRagModel("reader");
			const chunks = [];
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
			}
			assert.equal(embeddingRequests.length, 2);
			for (const request of embeddingRequests) {
				assert.equal(request.model, "qwen3.7-text-embedding-flash");
			}
			assert.doesNotMatch(
				JSON.stringify(context.getMessages()),
				/Private reference document/,
			);
			assert.match(JSON.stringify(context.getMessages()), /\/goal literal/);

			await new OpenAIModel().response(context, "follow up");
			assert.doesNotMatch(
				JSON.stringify(chatRequests.at(-1).messages),
				/Private reference document/,
			);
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
					false,
				);
				agent.addMessage(
					`Answer ${index} ${"a".repeat(5000)}`,
					"reader",
					false,
					false,
				);
			}
			const firstRequest = chatRequests.length;
			await agent.response("reader", "first new question");
			const [compact, chat] = chatRequests.slice(firstRequest);
			assert.match(compact.messages.at(-1).content, /<summary>/);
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
