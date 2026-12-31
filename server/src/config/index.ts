import dotenv from "dotenv";
import pino from "pino";
import { z } from "zod";

dotenv.config({ quiet: true });

export const logger = pino();
const port = z.coerce.number().int().min(1).max(65535);
const field = z.string().trim().min(1);
const schema = z.object({
	TRUST_PROXY: z.enum(["true", "false"]).default("false"),
	APP_HOST: field.default("127.0.0.1"),
	APP_PORT: port.default(8088),
	REDIS_ENABLED: z.enum(["true", "false"]).default("false"),
	REDIS_HOST: field.default("127.0.0.1"),
	REDIS_PORT: port.default(6379),
	REDIS_DB: z.coerce.number().int().nonnegative().default(0),
	REDIS_PASSWORD: z.string().optional(),
	MYSQL_HOST: field.default("127.0.0.1"),
	MYSQL_PORT: port.default(3306),
	MYSQL_DB: field.default("yukino_chatbot"),
	MYSQL_USER: field.default("yukino"),
	MYSQL_PASSWORD: z.string().optional(),
	JWT_KEY: z.string().trim().min(32),
	JWT_ISSUER: field.default("yukino-chatbot"),
	JWT_SUBJECT: field.default("yukino-chatbot"),
	JWT_EXPIRE_DURATION: z.coerce.number().int().min(1).max(8760).default(24),
});

export function parseConfig(env: NodeJS.ProcessEnv) {
	const parsed = schema.safeParse(env);
	if (!parsed.success) {
		throw new Error(
			`Invalid server settings: ${parsed.error.issues.map((issue) => issue.path.join(".")).join(", ")}`,
		);
	}
	const s = parsed.data;
	return {
		app: {
			proxy: s.TRUST_PROXY === "true",
			host: s.APP_HOST,
			port: s.APP_PORT,
		},
		redis: {
			enabled: s.REDIS_ENABLED === "true",
			host: s.REDIS_HOST,
			port: s.REDIS_PORT,
			db: s.REDIS_DB,
			password: s.REDIS_PASSWORD || undefined,
		},
		mysql: {
			host: s.MYSQL_HOST,
			port: s.MYSQL_PORT,
			user: s.MYSQL_USER,
			password: s.MYSQL_PASSWORD,
			database: s.MYSQL_DB,
			charset: "utf8mb4",
		},
		jwt: {
			key: s.JWT_KEY,
			issuer: s.JWT_ISSUER,
			subject: s.JWT_SUBJECT,
			hours: s.JWT_EXPIRE_DURATION,
		},
	};
}
let config: ReturnType<typeof parseConfig> | undefined;
export function getConfig() {
	config ??= parseConfig(process.env);
	return config;
}
