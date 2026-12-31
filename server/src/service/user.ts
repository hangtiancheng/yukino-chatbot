import { Code } from "../code";
import { findUser, insertUser } from "../dao/user";
import { jwtToken } from "../utils/jwt";
import { checkPassword, hashPassword } from "../utils/password";

export async function login(
	username: string,
	password: string,
): Promise<[string, Code]> {
	const user = await findUser(username);
	const valid = await checkPassword(password, user?.password);
	if (!valid || !user) return ["", Code.PasswordError];
	return [jwtToken(user.id, user.username), Code.OK];
}

export async function register(
	username: string,
	password: string,
): Promise<[string, Code]> {
	try {
		const id = await insertUser(username, await hashPassword(password));
		return [jwtToken(id, username), Code.OK];
	} catch (error) {
		if (
			error instanceof Error &&
			"code" in error &&
			error.code === "ER_DUP_ENTRY"
		)
			return ["", Code.UserExist];
		throw error;
	}
}
