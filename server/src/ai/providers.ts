import {
	loadConfig,
	type ProviderConfig,
	resolveAPIKey,
	resolveDefaultProvider,
} from "@yukino.js/yukino/config";
import { z } from "zod";

const field = z.string().trim().min(1).optional();
const settingsSchema = z.object({
	YUKINO_CONFIG_PATH: field,
	YUKINO_AI_PROVIDER: field,
	YUKINO_EMBEDDING_PROVIDER: field,
	YUKINO_EMBEDDING_MODEL: field,
});

export function resolveAiConfig(environment: NodeJS.ProcessEnv) {
	const settings = settingsSchema.parse(environment);
	const config = loadConfig(settings.YUKINO_CONFIG_PATH);
	const named = (name: string) => {
		const matches = config.providers.filter(
			(provider) => provider.name === name,
		);
		if (matches.length !== 1)
			throw new Error(`Expected one Yukino provider named "${name}"`);
		return matches[0];
	};
	const chat = settings.YUKINO_AI_PROVIDER
		? named(settings.YUKINO_AI_PROVIDER)
		: resolveDefaultProvider(config.providers, config.default_provider);

	const apiKey = resolveAPIKey(chat).trim();
	if (!apiKey) throw new Error("Missing chat provider credentials");
	for (const provider of config.providers) {
		if (!z.url({ protocol: /^https?$/ }).safeParse(provider.base_url).success)
			throw new Error("Invalid Yukino provider URL");
	}
	const embeddingName = settings.YUKINO_EMBEDDING_PROVIDER;
	const embeddingModel = settings.YUKINO_EMBEDDING_MODEL;
	if (embeddingModel && !embeddingName)
		throw new Error(
			"YUKINO_EMBEDDING_MODEL requires YUKINO_EMBEDDING_PROVIDER",
		);
	const embeddings = embeddingName
		? resolveEmbeddings(named(embeddingName), chat, embeddingModel)
		: undefined;
	return {
		chat: { ...chat, api_key: apiKey, warming: undefined },
		embeddings,
		// Only model-loop preferences apply to plain, tool-free conversations.
		preferences: {
			auto_compaction: config.auto_compaction,
			auto_retry: config.auto_retry,
		},
	};
}

function resolveEmbeddings(
	provider: ProviderConfig,
	chat: ProviderConfig,
	model?: string,
) {
	if (provider.protocol !== "openai" && provider.protocol !== "openai-compat")
		throw new Error("Embeddings require an OpenAI-compatible endpoint");
	if (provider === chat && !model)
		throw new Error(
			"Set YUKINO_EMBEDDING_MODEL when sharing the chat provider",
		);
	const apiKey = resolveAPIKey(provider).trim();
	if (!apiKey) throw new Error("Missing embedding provider credentials");
	return {
		name: provider.name,
		baseURL: provider.base_url,
		apiKey,
		model: model ?? provider.model,
	};
}

let snapshot: ReturnType<typeof resolveAiConfig> | undefined;
export function getAiConfig() {
	snapshot ??= resolveAiConfig(process.env);
	return snapshot;
}
