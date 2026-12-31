import type { Context, Next } from "koa";
import { Code } from "../code";
import { codeOf } from "../controller/response";
import { parseToken } from "../utils/jwt";

export async function auth(ctx: Context, next: Next): Promise<void> {
	const token = /^Bearer ([^\s]+)$/i.exec(ctx.get("Authorization"))?.[1];
	const user = token && parseToken(token);
	if (!user) {
		ctx.set("WWW-Authenticate", "Bearer");
		ctx.status = 401;
		ctx.body = codeOf(Code.TokenInvalid);
		return;
	}
	ctx.state.username = user.username;
	await next();
}
