import { getDb } from "../db/mysql";
import type { SessionDto } from "../model/session";

export function getSessionById(id: string, username: string) {
	return getDb()("sessions").where({ id, username }).first("id");
}

export function getSessionByUsername(username: string): Promise<SessionDto[]> {
	return getDb()("sessions")
		.select("id", "title")
		.where({ username })
		.orderBy("updated_at", "desc")
		.orderBy("id");
}
