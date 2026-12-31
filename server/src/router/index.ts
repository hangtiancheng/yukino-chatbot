import Router from "@koa/router";
import { aiRouter } from "./ai";
import { fileRouter } from "./file";
import { userRouter } from "./user";

export function initRouter(): Router {
	const router = new Router({ prefix: "/api/v1" });
	router.use("/user", userRouter().routes());
	router.use("/ai", aiRouter().routes());
	router.use("/file", fileRouter().routes());
	return router;
}
