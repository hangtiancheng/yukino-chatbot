import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import jwt from "jsonwebtoken";
import { parseConfig } from "../src/config/index.ts";
import { documentDirectory } from "../src/service/file.ts";
import { emailSchema, jwtToken, parseToken } from "../src/utils/jwt.ts";
import { checkPassword, hashPassword } from "../src/utils/password.ts";

test("settings reject weak keys, partial numbers and invalid switches", () => {
	const JWT_KEY = randomUUID();
	assert.throws(() => parseConfig({ JWT_KEY: "short" }), /JWT_KEY/);
	for (const env of [
		{ APP_PORT: "5000foo" },
		{ MYSQL_PORT: "0" },
		{ REDIS_ENABLED: "yes" },
		{ JWT_EXPIRE_DURATION: "-1" },
	])
		assert.throws(() => parseConfig({ JWT_KEY, ...env }));
	assert.equal(parseConfig({ JWT_KEY }).redis.enabled, false);
});
test("passwords use salted hashes and verify exactly", async () => {
	const p = "a password with spaces ";
	const hash = await hashPassword(p);
	assert.notEqual(hash, await hashPassword(p));
	assert.ok(await checkPassword(p, hash));
	assert.equal(await checkPassword(p.trim(), hash), false);
	assert.equal(await checkPassword(p, "obsolete"), false);
});
test("token checks include claims, issuer, expiry and algorithm", () => {
	const key = randomUUID();
	Object.assign(process.env, {
		JWT_KEY: key,
		JWT_ISSUER: "test",
		JWT_SUBJECT: "test",
	});
	const payload = { id: 1, username: "a@example.com" };
	assert.equal(parseToken(jwtToken(payload.id, payload.username))?.id, 1);
	const valid = {
		iss: "test",
		sub: "test",
		...payload,
		exp: Math.floor(Date.now() / 1000) + 60,
	};
	for (const value of [
		{ iss: "bad" },
		{ sub: "bad" },
		{ id: 0 },
		{ username: ".." },
		{ exp: 1 },
	]) {
		assert.equal(parseToken(jwt.sign({ ...valid, ...value }, key)), null);
	}
	assert.equal(
		parseToken(jwt.sign({ ...payload, iss: "test", sub: "test" }, key)),
		null,
	);
	assert.equal(parseToken(jwt.sign(valid, key, { algorithm: "HS512" })), null);
	assert.equal(emailSchema.parse(" A@example.com "), "a@example.com");
	assert.notEqual(
		documentDirectory("a@example.com"),
		documentDirectory("b@example.com"),
	);
	assert.match(documentDirectory("../outside"), /^uploads[/\\][a-f0-9]{64}$/);
});
