import Router from "@koa/router";
import {
	chat,
	getChatHistoryList,
	getUserSessionsByUsername,
} from "../controller/session";
import { auth } from "../middleware/auth";

export function aiRouter(): Router {
	const router = new Router({ prefix: "/chat" });
	router.use(auth);
	router.get("/get-user-sessions-by-username", getUserSessionsByUsername);
	router.post("/get-chat-history-list", getChatHistoryList);
	router.post("/create-session-and-send-message", chat(true, false));
	router.post("/send-message-2-session", chat(false, false));
	router.post("/create-session-and-send-message-stream", chat(true, true));
	router.post("/send-message-stream-2-session", chat(false, true));
	return router;
}
