import type { Context } from "koa";
import { z } from "zod";
import { Code } from "../code";
import * as users from "../service/user";
import { emailSchema } from "../utils/jwt";
import { codeOf, success } from "./response";

const credentials = z.strictObject({
	email: emailSchema,
	password: z
		.string()
		.min(8)
		.max(128)
		.refine((value) => value.isWellFormed()),
});

function authenticate(action: typeof users.login) {
	return async (ctx: Context) => {
		const parsed = credentials.safeParse(ctx.request.body);
		if (!parsed.success) {
			ctx.body = codeOf(Code.ParamsInvalid);
			return;
		}
		const { email, password } = parsed.data;
		const [token, code] = await action(email, password);
		ctx.body =
			code === Code.OK ? success({ token, username: email }) : codeOf(code);
	};
}

export const login = authenticate(users.login);
export const register = authenticate(users.register);
