import { getDb } from "../db/mysql";
import type { Message } from "../model/message";

function messages() {
	return getDb()<Message>("messages");
}

export async function getMessageBySessionId(
	sessionId: string,
	username: string,
): Promise<Message[]> {
	return messages()
		.where({ session_id: sessionId, username })
		.orderBy("id", "asc");
}
