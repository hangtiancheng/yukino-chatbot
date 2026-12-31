import knex, { type Knex } from "knex";
import { getConfig, logger } from "../config";

let db: Knex;

export async function initMysql(): Promise<void> {
	db = knex({
		client: "mysql2",
		connection: getConfig().mysql,
		pool: { min: 0, max: 80 },
		acquireConnectionTimeout: 10000,
	});
	try {
		await table("users", (t) => {
			t.increments("id");
			t.string("username", 254).notNullable().unique();
			t.string("password", 256).notNullable();
			t.timestamps(true, true);
		});
		if (await db.schema.hasColumn("users", "deleted_at")) {
			throw new Error("Incompatible users table. Configure a fresh MYSQL_DB.");
		}
		await table("sessions", (t) => {
			t.string("id", 36).primary();
			t.string("username", 254)
				.notNullable()
				.references("username")
				.inTable("users");
			t.string("title", 128).notNullable();
			t.timestamps(true, true);
			t.index(["username", "updated_at"]);
		});
		await table("chat_contexts", (t) => {
			t.string("session_id", 36)
				.primary()
				.references("id")
				.inTable("sessions")
				.onDelete("CASCADE");
			t.text("snapshot", "longtext").notNullable();
		});
		await table("chat_requests", (t) => {
			t.string("session_id", 36)
				.notNullable()
				.references("id")
				.inTable("sessions")
				.onDelete("CASCADE");
			t.string("request_id", 36).notNullable();
			t.string("fingerprint", 64).notNullable();
			t.text("answer", "longtext").nullable();
			t.primary(["session_id", "request_id"]);
		});
		await table("messages", (t) => {
			t.bigIncrements("id");
			t.string("session_id", 36)
				.notNullable()
				.references("id")
				.inTable("sessions")
				.onDelete("CASCADE");
			t.string("username", 254).notNullable();
			t.text("content", "longtext").notNullable();
			t.boolean("is_user").notNullable();
			t.timestamp("created_at").defaultTo(db.fn.now());
			t.index(["session_id", "id"]);
		});
		logger.info("MySQL initialized");
	} catch (error) {
		await db.destroy();
		throw error;
	}
}

async function table(
	name: string,
	define: (table: Knex.CreateTableBuilder) => void,
) {
	if (await db.schema.hasTable(name)) return;
	try {
		await db.schema.createTable(name, (t) => {
			t.engine("InnoDB");
			t.charset("utf8mb4");
			t.collate("utf8mb4_bin");
			define(t);
		});
	} catch (error) {
		if (
			!(
				error instanceof Error &&
				"code" in error &&
				error.code === "ER_TABLE_EXISTS_ERROR"
			)
		)
			throw error;
	}
}

export function getDb(): Knex {
	return db;
}
