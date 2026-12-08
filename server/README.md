# server

The **backend** of [`yukino-chatbot`](../..) — a full-stack AI chat application
with RAG-powered knowledge-base Q&A. A Koa 3 API server with the Yukino SDK for chat,
MySQL (Knex) for persistence, and Redis with an in-process LRU fallback for caching.

## Highlights

- **Streaming SSE responses** — token-by-token delivery to the client.
- **RAG pipeline** — document chunking, embedding, and cosine similarity search
  over each user's knowledge base, exposed through the `openai-rag` model.
- **JWT auth** — email registration/login; each user keeps isolated sessions.
- **Resilient caching** — Redis preferred, automatic in-process LRU fallback so
  the server runs with zero external dependencies.
- **Yukino providers** — `ds-openai` supplies chat and `ali-openai` supplies embeddings.

## Architecture

The server follows a layered structure:

```
router → controller → service → dao → db
        (middleware: auth, error handling)
```

The `ai/` module uses `@yukino.js/yukino/sdk` for chat, streaming, and automatic
context compaction. The `rag/` module uses LangChain's `RecursiveCharacterTextSplitter`,
`OpenAIEmbeddings` with `qwen3.7-text-embedding-flash`, and `MemoryVectorStore` for
retrieval. Both providers come from `~/.yukino/config.yaml`.

## Getting started

Run from the repository root:

```sh
pnpm install
cp server/.env.example server/.env   # configure MySQL and Redis
pnpm dev:server        # tsx watch src/main.ts
```

| Command              | Description             |
| -------------------- | ----------------------- |
| `pnpm dev:server`    | Dev server (watch)      |
| `pnpm format:server` | Format with Biome       |
| `pnpm lint:server`   | `biome check --write`   |
| `pnpm build:server`  | Rollup production build |

## Layout

```
server/
├── src/
│   ├── ai/            # Yukino SDK chat and provider selection
│   ├── rag/           # chunking, embedding, retrieval
│   ├── controller/    # request handlers
│   ├── service/       # business logic
│   ├── dao/           # data access (Knex)
│   ├── db/            # MySQL / Redis connections
│   ├── middleware/    # auth, error handling
│   └── main.ts        # Koa app bootstrap
└── rollup.config.js
```
