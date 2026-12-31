import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

function derive(password: string, salt: Buffer) {
	return new Promise<Buffer>((resolve, reject) => {
		scrypt(
			password,
			salt,
			64,
			{ N: 1 << 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
			(error, key) => (error ? reject(error) : resolve(key)),
		);
	});
}

export async function hashPassword(password: string) {
	const salt = randomBytes(16);
	const key = await derive(password, salt);
	return `scrypt$${salt.toString("hex")}$${key.toString("hex")}`;
}

export async function checkPassword(password: string, stored?: string) {
	const parts = /^scrypt\$([a-f0-9]{32})\$([a-f0-9]{128})$/.exec(stored ?? "");
	// Keep the same expensive operation for unknown accounts.
	const key = await derive(
		password,
		parts ? Buffer.from(parts[1], "hex") : randomBytes(16),
	);
	return !!parts && timingSafeEqual(key, Buffer.from(parts[2], "hex"));
}
