import Redis from "ioredis";
import type { Context, Next } from "koa";
import { LRUCache } from "lru-cache";
import { Code } from "../code";
import { getConfig, logger } from "../config";
import { codeOf } from "../controller/response";

let redis: Redis | undefined;
const attempts = new LRUCache<string, number>({ max: 10000, ttl: 60000 });
const increment = `
local count = redis.call("INCR", KEYS[1])
if count == 1 then redis.call("EXPIRE", KEYS[1], 60) end
return count`;

export function initCache() {
	const { enabled, ...options } = getConfig().redis;
	if (!enabled) return;
	redis = new Redis({
		...options,
		enableOfflineQueue: false,
		maxRetriesPerRequest: 0,
		commandTimeout: 1000,
		retryStrategy: () => 10000,
	});
	redis.on("error", () =>
		logger.warn("Redis unavailable, using local authentication limits"),
	);
	redis.on("ready", () => logger.info("Redis connected"));
}

export function closeCache() {
	redis?.disconnect();
	redis = undefined;
}

async function countAttempts(ip: string) {
	const local = (attempts.get(ip) ?? 0) + 1;
	attempts.set(ip, local, { noUpdateTTL: local > 1 });
	if (redis?.status === "ready") {
		try {
			return Math.max(
				local,
				Number(await redis.eval(increment, 1, `yukino:auth:${ip}`)),
			);
		} catch {
			logger.warn("Redis counter unavailable");
		}
	}
	return local;
}

let active = 0;
export async function limitAuth(ctx: Context, next: Next) {
	if ((await countAttempts(ctx.ip)) > 20 || active >= 8) {
		ctx.status = 429;
		ctx.set("Retry-After", "60");
		ctx.body = codeOf(Code.TooManyRequests);
		return;
	}
	active++;
	try {
		await next();
	} finally {
		active--;
	}
}
