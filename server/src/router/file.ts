import multer from "@koa/multer";
import Router from "@koa/router";
import { Code } from "../code";
import { uploadFile } from "../controller/file";
import { codeOf } from "../controller/response";
import { auth } from "../middleware/auth";
import { FILE_LIMIT } from "../service/file";

const parse = multer({
	storage: multer.memoryStorage(),
	limits: { fileSize: FILE_LIMIT + 1, files: 1, fields: 0, parts: 2 },
}).single("file");

export function fileRouter(): Router {
	const router = new Router();
	router.post("/upload", auth, async (ctx) => {
		try {
			await parse(ctx, async () => {});
		} catch (error) {
			const tooLarge =
				error instanceof Error &&
				"code" in error &&
				error.code === "LIMIT_FILE_SIZE";
			ctx.status = tooLarge ? 413 : 400;
			ctx.body = codeOf(tooLarge ? Code.DocumentLimit : Code.ParamsInvalid);
			return;
		}
		await uploadFile(ctx);
	});
	return router;
}
