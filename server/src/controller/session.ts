import type { Context } from "koa";
import { z } from "zod";
import { ModelType } from "../ai/model";
import { Code } from "../code";
import sessionService from "../service/session";
import { codeOf, success } from "./response";

const id = z.uuid().toLowerCase();
const questionSchema = z.strictObject({
	question: z
		.string()
		.trim()
		.min(1)
		.max(32000)
		.refine((text) => text.isWellFormed()),
	model_type: z.enum(ModelType),
	request_id: id.optional(),
});
const followUpSchema = questionSchema.extend({ session_id: id });
const sessionIdSchema = z.strictObject({ session_id: id });

export async function getUserSessionsByUsername(ctx: Context) {
	const sessions = await sessionService.getSessionsByUsername(
		ctx.state.username,
	);
	ctx.body = success({ sessions });
}

export function chat(create: boolean, stream: boolean) {
	return async (ctx: Context) => {
		const parsed = (create ? questionSchema : followUpSchema).safeParse(
			ctx.request.body,
		);
		if (!parsed.success) {
			ctx.body = codeOf(Code.ParamsInvalid);
			return;
		}
		const res = ctx.res;
		const controller = new AbortController();
		const cancel = () => controller.abort();
		res.once("close", cancel);
		res.once("error", cancel);
		if (res.destroyed) cancel();
		const signal = AbortSignal.any([
			controller.signal,
			AbortSignal.timeout(120000),
		]);
		const send = (value: unknown) => {
			signal.throwIfAborted();
			const frame = `data: ${JSON.stringify(value)}\n\n`;
			if (
				res.destroyed ||
				res.writableEnded ||
				res.writableLength + Buffer.byteLength(frame) > 1024 * 1024
			) {
				cancel();
				signal.throwIfAborted();
			}
			res.write(frame);
		};
		try {
			if (stream) {
				ctx.respond = false;
				res.writeHead(200, {
					"Content-Type": "text/event-stream; charset=utf-8",
					"Cache-Control": "no-store, no-transform",
					"X-Accel-Buffering": "no",
				});
				res.flushHeaders();
			}
			const { code, ...result } = await sessionService.turn({
				username: ctx.state.username,
				...parsed.data,
				signal,
				onText: stream ? send : undefined,
				onSession: stream ? (session_id) => send({ session_id }) : undefined,
			});
			const body = { ...codeOf(code), ...result };
			if (!stream) {
				ctx.body = body;
			} else if (!res.destroyed && !res.writableEnded) {
				res.write(
					code === Code.OK
						? "data: [DONE]\n\n"
						: `event: error\ndata: ${JSON.stringify(body)}\n\n`,
				);
			}
		} finally {
			res.off("close", cancel);
			res.off("error", cancel);
			if (stream && !res.destroyed && !res.writableEnded) res.end();
		}
	};
}

export async function getChatHistoryList(ctx: Context) {
	const parsed = sessionIdSchema.safeParse(ctx.request.body);
	if (!parsed.success) {
		ctx.body = codeOf(Code.ParamsInvalid);
		return;
	}
	const [history, code] = await sessionService.getChatHistoryList(
		ctx.state.username,
		parsed.data.session_id,
	);
	ctx.body = code === Code.OK ? success({ history }) : codeOf(code);
}
