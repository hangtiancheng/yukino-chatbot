import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createConnection } from "mysql2/promise";
import { createApp } from "../src/app.ts";
import { getDb, initMysql } from "../src/db/mysql.ts";
import { FILE_LIMIT } from "../src/service/file.ts";

test("HTTP, Yukino and MySQL transactions", { timeout: 60000 }, async (t) => {
	const dbName = `yukino_test_${randomUUID().replaceAll("-", "")}`;
	const admin = await createConnection({
		host: process.env.MYSQL_HOST ?? "127.0.0.1",
		port: Number(process.env.MYSQL_PORT ?? 3306),
		user: process.env.MYSQL_USER ?? "yukino",
		password: process.env.MYSQL_PASSWORD,
	});
	const cwd = process.cwd();
	const dir = await mkdtemp(join(tmpdir(), "chat-http-"));
	process.chdir(dir);
	t.after(async () => {
		process.chdir(cwd);
		await rm(dir, { recursive: true, force: true });
		await getDb()?.destroy();
		try {
			await admin.query(`DROP DATABASE IF EXISTS ${dbName}`);
		} finally {
			await admin.end();
		}
	});
	await admin.query(`CREATE DATABASE ${dbName}`);
	const prompts: string[] = [];
	const waiting = Promise.withResolvers<void>();
	const provider = createServer(async (req, res) => {
		let raw = "";
		for await (const chunk of req) raw += chunk;
		const body = JSON.parse(raw);
		if (req.url === "/embeddings") {
			res.setHeader("Content-Type", "application/json");
			res.end(JSON.stringify({ data: [{ index: 0, embedding: [1, 0] }] }));
			return;
		}
		const prompt = body.messages.at(-1).content;
		prompts.push(prompt);
		if (prompt === "fail") {
			res.writeHead(401);
			res.end();
			return;
		}
		if (prompt === "wait") {
			waiting.resolve();
			return;
		}
		res.writeHead(200, { "Content-Type": "text/event-stream" });
		for (const choice of [
			{ delta: { content: "Answer 雪" }, finish_reason: null },
			{ delta: {}, finish_reason: "stop" },
		]) {
			res.write(
				`data: ${JSON.stringify({ choices: [{ index: 0, ...choice }] })}\n\n`,
			);
		}
		res.end("data: [DONE]\n\n");
	});
	provider.listen(0, "127.0.0.1");
	await once(provider, "listening");
	const address = provider.address();
	assert.ok(address && typeof address === "object");
	const config = join(dir, "config.yaml");
	await writeFile(
		config,
		JSON.stringify({
			auto_retry: false,
			providers: [
				{
					name: "test",
					protocol: "openai-compat",
					api_key: "fake",
					model: "test",
					reasoning: false,
					base_url: `http://127.0.0.1:${address.port}`,
				},
			],
		}),
	);
	Object.assign(process.env, {
		MYSQL_DB: dbName,
		JWT_KEY: randomUUID(),
		YUKINO_CONFIG_PATH: config,
		YUKINO_AI_PROVIDER: "test",
		YUKINO_EMBEDDING_PROVIDER: "test",
		YUKINO_EMBEDDING_MODEL: "embed",
		HOME: dir,
	});
	t.after(() => {
		provider.closeAllConnections();
		provider.close();
	});
	await initMysql();
	const server = createApp().listen(0, "127.0.0.1");
	await once(server, "listening");
	t.after(() => {
		server.closeAllConnections();
		server.close();
	});
	const addr = server.address();
	assert.ok(addr && typeof addr === "object");
	const base = `http://127.0.0.1:${addr.port}/api/v1`;
	const request = (
		path: string,
		data?: unknown,
		token?: string,
		signal?: AbortSignal,
	) =>
		fetch(base + path, {
			method: data === undefined ? "GET" : "POST",
			headers: {
				...(data instanceof FormData
					? {}
					: { "Content-Type": "application/json" }),
				...(token ? { Authorization: `Bearer ${token}` } : {}),
			},
			body: data instanceof FormData ? data : JSON.stringify(data),
			signal,
		});
	const api = async (path: string, data?: unknown, token?: string) =>
		(await request(path, data, token)).json() as Promise<{
			code: number;
			token: string;
			session_id: string;
			answer: string;
			filename: string;
			sessions: unknown[];
			history: { content: string }[];
		}>;
	const creds = { email: "Test@example.com", password: "correct horse" };
	const a = (await api("/user/register", creds)).token;
	assert.ok(a);
	assert.equal((await api("/user/register", creds)).code, 2002);
	assert.equal((await api("/user/login", creds)).code, 1000);
	assert.equal(
		(await api("/user/login", { ...creds, password: "wrong password" })).code,
		2004,
	);
	const b = (
		await api("/user/register", { ...creds, email: "other@example.com" })
	).token;
	assert.ok(b);
	// Five attempts above. Login and registration share a single IP limit.
	for (let attempt = 6; attempt <= 20; attempt++) {
		assert.equal((await api("/user/login", {})).code, 2001);
	}
	const limited = await request("/user/register", {});
	assert.equal(limited.status, 429);
	assert.equal(limited.headers.get("Retry-After"), "60");
	assert.partialDeepStrictEqual(await limited.json(), { code: 2011 });
	const root = "/ai/chat/";
	const list = `${root}get-user-sessions-by-username`;
	const history = `${root}get-chat-history-list`;
	const create = `${root}create-session-and-send-message`;
	const follow = `${root}send-message-2-session`;
	assert.equal((await request(`${list}?token=${a}`)).status, 401);
	assert.equal((await request(list, undefined, "invalid")).status, 401);
	const turn = {
		model_type: "openai",
		question: "hello",
		request_id: randomUUID(),
	};
	const [one, two] = await Promise.all([
		api(create, turn, a),
		api(create, turn, a),
	]);
	assert.equal(one.code, 1000);
	assert.deepEqual(one, two);
	assert.equal(prompts.length, 1);
	const session = { session_id: one.session_id };
	assert.equal(
		(await api(create, { ...turn, question: "changed" }, a)).code,
		2001,
	);
	assert.equal((await api(history, session, b)).code, 2009);
	assert.equal((await api(follow, { ...turn, ...session }, b)).code, 2009);
	assert.deepEqual((await api(list, undefined, b)).sessions, []);
	const stream = await request(`${create}-stream`, turn, a);
	assert.match(
		await stream.text(),
		/session_id.*\n\ndata: "Answer 雪"\n\ndata: \[DONE\]/,
	);
	assert.equal(prompts.length, 1);
	const upload = async (name: string, content: string) => {
		const data = new FormData();
		data.set("file", new Blob([content]), name);
		return api("/file/upload", data, a);
	};
	assert.equal((await upload("bad.exe", "test")).code, 2001);
	assert.equal((await upload("bad.json", "{")).code, 2001);
	assert.equal(
		(await upload("big.txt", "a".repeat(FILE_LIMIT + 1))).code,
		2012,
	);
	const doc = await upload("ok.JSON", '{"name":"a private fact"}');
	assert.match(doc.filename, /^[a-f0-9]{64}\.json$/);
	const rag = { question: "what?", model_type: "openai-rag" };
	assert.match((await api(create, rag, b)).answer, /No matching/);
	const reply = await request(
		`${root}send-message-stream-2-session`,
		{ ...session, ...rag },
		a,
	);
	assert.match(await reply.text(), /Answer 雪"\n\ndata: \[DONE\]/);
	assert.match(prompts.at(-1) ?? "", /a private fact/);
	const failed = await request(
		`${root}send-message-stream-2-session`,
		{ ...session, model_type: "openai", question: "fail" },
		a,
	);
	const error = await failed.text();
	assert.match(error, /event: error/);
	assert.doesNotMatch(error, /DONE/);
	assert.deepEqual(
		(await api(history, session, a)).history.map(
			(m: { content: string }) => m.content,
		),
		["hello", "Answer 雪", "what?", "Answer 雪", "fail"],
	);
	const controller = new AbortController();
	const request_id = randomUUID();
	const pending = await request(
		`${create}-stream`,
		{ question: "wait", model_type: "openai", request_id },
		a,
		controller.signal,
	);
	await waiting.promise;
	controller.abort();
	await pending.body?.cancel().catch(() => {});
	// A competing insert waits for the provisional session lock. A committed
	// first attempt would reject the changed question for this request ID.
	const retry = await api(create, { ...turn, request_id }, a);
	assert.equal(retry.code, 1000);
	assert.equal((await api(list, undefined, a)).sessions.length, 2);
});
