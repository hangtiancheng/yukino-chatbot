import Router from "@koa/router";
import { login, register } from "../controller/user";
import { limitAuth } from "../db/cache";

export function userRouter(): Router {
	const router = new Router();
	router.post("/login", limitAuth, login);
	router.post("/register", limitAuth, register);
	return router;
}
