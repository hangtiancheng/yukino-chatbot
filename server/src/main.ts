import { getAiConfig } from "./ai/providers";
import { createApp } from "./app";
import { getConfig, logger } from "./config";
import { closeCache, initCache } from "./db/cache";
import { getDb, initMysql } from "./db/mysql";

async function main() {
	const { host, port } = getConfig().app;
	getAiConfig();
	const app = createApp();
	await initMysql();
	initCache();
	const server = app.listen(port, host, () =>
		logger.info({ host, port }, "Chat API listening"),
	);
	let closing = false;
	const shutdown = () => {
		if (closing) return;
		closing = true;
		server.close(async () => {
			closeCache();
			await getDb().destroy();
		});
	};
	server.on("error", (error) => {
		logger.error(
			{ code: (error as NodeJS.ErrnoException).code },
			"HTTP server failed",
		);
		process.exitCode = 1;
		shutdown();
	});
	process.once("SIGINT", shutdown);
	process.once("SIGTERM", shutdown);
}

main().catch((error) => {
	logger.fatal(
		{ message: error instanceof Error ? error.message : "Startup failed" },
		"Cannot start chat API",
	);
	process.exitCode = 1;
});
