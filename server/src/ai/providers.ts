import { loadConfig } from "@yukino.js/yukino";
import type { ProviderConfig } from "@yukino.js/yukino/sdk";

export function getYukinoProvider(name: string): ProviderConfig {
	const { providers } = loadConfig();
	const provider = providers.find((candidate) => candidate.name === name);
	if (!provider) {
		throw new Error(`Provider ${name} is missing from ~/.yukino/config.yaml`);
	}
	return provider;
}
