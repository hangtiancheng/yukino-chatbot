import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { MemoryVectorStore } from "@langchain/classic/vectorstores/memory";
import { Document } from "@langchain/core/documents";
import { OpenAIEmbeddings } from "@langchain/openai";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { resolveAPIKey } from "@yukino.js/yukino";
import { getYukinoProvider } from "../ai/providers";
import { logger } from "../config";

const CHUNK_SIZE = 1000;
const CHUNK_OVERLAP = 200;
const EMBEDDING_MODEL = "qwen3.7-text-embedding-flash";
const EMBEDDING_BATCH_SIZE = 10;
const RETRIEVAL_LIMIT = 5;

async function loadDocuments(docsPath: string): Promise<Document[]> {
	const files = await readdir(docsPath, { withFileTypes: true }).catch(
		(err) => {
			if (err.code === "ENOENT") return [];
			throw err;
		},
	);
	const documents: Document[] = [];
	for (const file of files) {
		if (!file.isFile() || !/\.(md|txt|json)$/.test(file.name)) continue;
		const source = join(docsPath, file.name);
		try {
			const pageContent = await readFile(source, "utf8");
			if (!pageContent.trim()) continue;
			documents.push(
				new Document({
					pageContent,
					metadata: { source, file_name: file.name },
				}),
			);
		} catch (err) {
			logger.error({ file: file.name, err }, "Failed to load file");
		}
	}
	return documents;
}

export async function retrieveDocuments(
	username: string,
	query: string,
): Promise<string[]> {
	const documents = await loadDocuments(join("uploads", username));
	if (documents.length === 0) return [];

	const splitter = new RecursiveCharacterTextSplitter({
		chunkSize: CHUNK_SIZE,
		chunkOverlap: CHUNK_OVERLAP,
	});
	const chunks = await splitter.splitDocuments(documents);
	if (chunks.length === 0) return [];

	const provider = getYukinoProvider("ali-openai");
	const embeddings = new OpenAIEmbeddings({
		configuration: { baseURL: provider.base_url },
		apiKey: resolveAPIKey(provider),
		model: EMBEDDING_MODEL,
		encodingFormat: "float",
		batchSize: EMBEDDING_BATCH_SIZE,
		stripNewLines: false,
	});
	const store = await MemoryVectorStore.fromDocuments(chunks, embeddings);
	const matches = await store.similaritySearch(query, RETRIEVAL_LIMIT);
	return matches.map(({ pageContent }) => pageContent);
}

export function buildRagPrompt(
	userMessage: string,
	documents: string[],
): string {
	const context = documents
		.map((document, index) => `[Document ${index + 1}]: ${document}`)
		.join("\n\n");
	return `
Answer the user's question based on the following reference documents. If the documents do not contain the relevant information, please state that the information could not be found.

Reference Documents:
${context}

User Question: ${userMessage}

Please provide an accurate and complete answer:`;
}
