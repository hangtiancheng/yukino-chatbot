import { bodyParser } from "@koa/bodyparser";
import Koa from "koa";
import { Code } from "./code";
import { getConfig, logger } from "./config";
import { codeOf } from "./controller/response";
import { initRouter } from "./router";

export function createApp() {
	const app = new Koa({ proxy: getConfig().app.proxy, maxIpsCount: 1 });
	app.on("error", () => logger.error("HTTP error"));
	app.use(async (ctx, next) => {
		ctx.set("Cache-Control", "no-store");
		ctx.set("X-Content-Type-Options", "nosniff");
		try {
			await next();
		} catch (error) {
			if (ctx.headerSent || ctx.res.destroyed) {
				ctx.res.end();
				return;
			}
			const status =
				error instanceof Error && "status" in error ? error.status : undefined;
			if (typeof status === "number" && status >= 400 && status < 500) {
				ctx.status = status;
				ctx.body = codeOf(Code.ParamsInvalid);
				return;
			}
			logger.error({ path: ctx.path }, "Request failed");
			ctx.status = 500;
			ctx.body = codeOf(Code.ServerError);
		}
	});
	app.use(bodyParser({ enableTypes: ["json"], jsonLimit: "256kb" }));
	const router = initRouter();
	app.use(router.routes());
	app.use(router.allowedMethods());
	return app;
}
