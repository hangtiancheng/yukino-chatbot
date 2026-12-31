import type { Context } from "koa";
import { Code } from "../code";
import { uploadFile4rag } from "../service/file";
import { codeOf, success } from "./response";

export async function uploadFile(ctx: Context) {
	if (!ctx.file) {
		ctx.body = codeOf(Code.ParamsInvalid);
		return;
	}
	const { code, filename } = await uploadFile4rag(ctx.state.username, ctx.file);
	ctx.body = code === Code.OK ? success({ filename }) : codeOf(code);
}
