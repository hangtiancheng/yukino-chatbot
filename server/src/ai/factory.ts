import { type AiModel, ModelType, OpenAIModel, OpenAIRagModel } from "./model";

export function createAiModel(type: ModelType, username: string): AiModel {
	switch (type) {
		case ModelType.OPENAI_MODEL:
			return new OpenAIModel();
		case ModelType.OPENAI_RAG_MODEL:
			if (!username.trim()) throw new Error("RAG model requires a user");
			return new OpenAIRagModel(username);
	}
}
