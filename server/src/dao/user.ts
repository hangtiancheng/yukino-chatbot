import { getDb } from "../db/mysql";

interface User {
	id: number;
	username: string;
	password: string;
}

export async function insertUser(username: string, password: string) {
	const [id] = await getDb()<User>("users").insert({ username, password });
	return id;
}

export function findUser(username: string) {
	return getDb()<User>("users").where({ username }).first();
}
