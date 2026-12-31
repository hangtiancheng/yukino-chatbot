# Yukino Chatbot API

[Workspace setup](../README.md#quick-start) · [Browser client](../client/README.md)

Koa serves `/api/v1`. Routers attach authorization and multipart parsing, controllers validate JSON and frame SSE, and services coordinate MySQL, the Yukino SDK and LangChain. Start with `pnpm dev:server` from the repository root. The package runs in `server/`, where dotenv reads `.env`.

## Configuration

Copy [.env.example](.env.example). Shell values take precedence. Restart after changing configuration.

| Settings | Default | Meaning |
| --- | --- | --- |
| `APP_HOST` / `APP_PORT` | `127.0.0.1` / `8088` | API bind address |
| `TRUST_PROXY` | `false` | Enable only behind a trusted proxy that overwrites the client IP header and prevents direct API access |
| `MYSQL_HOST` / `MYSQL_PORT` | `127.0.0.1` / `3306` | MySQL 8 with utf8mb4 |
| `MYSQL_DB` / `MYSQL_USER` / `MYSQL_PASSWORD` | `yukino_chatbot` / `yukino` / unset | Pre-create the database and account |
| `JWT_KEY` | required | Random signing secret of at least 32 characters |
| `JWT_ISSUER` / `JWT_SUBJECT` | `yukino-chatbot` | Required token claims |
| `JWT_EXPIRE_DURATION` | `24` | Token lifetime in hours, 1–8760 |
| `REDIS_ENABLED` | `false` | Share authentication attempt counts across replicas |
| `REDIS_HOST` / `REDIS_PORT` / `REDIS_DB` / `REDIS_PASSWORD` | `127.0.0.1` / `6379` / `0` / unset | Optional Redis connection |

The app normalizes email addresses to lowercase. It hashes passwords with scrypt and a random per-account salt. Authentication uses HS256 bearer tokens. Sign-out clears the browser token. Tokens remain valid until expiry or key rotation. Registration is open and email ownership is unverified. Restrict network access where necessary.

Login and registration share a limit of 20 attempts per source IP per minute and eight concurrent authentication handlers per process. A local LRU counter remains active when Redis is disabled or unavailable. Check proxy settings if all clients appear to share a limit.

## Providers

Run with a dedicated HOME. The SDK loads `~/.yukino/config.yaml` or `YUKINO_CONFIG_PATH` at startup. Replace the example URL and model. Set `OPENAI_API_KEY` for OpenAI protocols or `ANTHROPIC_API_KEY` for Anthropic. YAML `api_key` takes precedence.

```yaml
default_provider: 0
auto_retry: true
auto_compaction: true
providers:
  - name: chat
    protocol: openai-compat
    base_url: https://provider.example/v1
    model: your-chat-model
    reasoning: false
    context_window: 32000
    max_output_tokens: 4096
```

- `YUKINO_AI_PROVIDER` selects a unique provider name instead of the zero-based default. Supported protocols are `openai` (Responses), `openai-compat` (Chat Completions) and `anthropic`.
- `YUKINO_EMBEDDING_PROVIDER` selects an OpenAI-compatible endpoint. Set `YUKINO_EMBEDDING_MODEL` when sharing the chat provider. For a dedicated provider, its YAML model is the default. Each YAML provider needs a distinct base URL.
- Without an embedding binding, ordinary chat works. A nonempty collection requires embeddings. An empty collection returns a local answer without a model call.

Each turn uses a temporary working directory and an in-memory SDK session. The server imports `createAgentSession` from `@yukino.js/yukino` and passes in a `SessionManager` from `@yukino.js/yukino/session`. The app disables project trust, tool access, memory, coordination, warming and CodeMode. Chat input beginning with a slash is literal. The provider receives a separate conversation view without the SDK’s host instruction prefix. Retrieved text augments only the current request and its continuations.

## API

Use JSON except for uploads. Send `Authorization: Bearer <token>` on every route except registration and login. JSON bodies are capped at 256 KiB. Check HTTP status and the JSON `code`.

| Method | Path under `/api/v1` | Body | Success fields |
| --- | --- | --- | --- |
| POST | `/user/register` | `email`, `password` | `username`, `token` |
| POST | `/user/login` | `email`, `password` | `username`, `token` |
| GET | `/ai/chat/get-user-sessions-by-username` | none | `sessions` with `id`, `title` |
| POST | `/ai/chat/get-chat-history-list` | `session_id` | `history` with `is_user`, `content` |
| POST | `/ai/chat/create-session-and-send-message` | turn | `session_id`, `answer` |
| POST | `/ai/chat/send-message-2-session` | turn and `session_id` | `session_id`, `answer` |
| POST | `/ai/chat/create-session-and-send-message-stream` | turn | SSE |
| POST | `/ai/chat/send-message-stream-2-session` | turn and `session_id` | SSE |
| POST | `/file/upload` | multipart field `file` | `filename` |

A turn requires a trimmed nonempty `question` up to 32,000 UTF-16 units and `model_type` equal to `openai` or `openai-rag`. Use an optional UUID `request_id` for retries. The model names refer to chat modes. YAML determines the actual protocol.

```sh
curl -N http://127.0.0.1:8088/api/v1/ai/chat/create-session-and-send-message-stream \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"question":"Summarize my notes","model_type":"openai-rag"}'
```

A new stream starts with a provisional session ID. Subsequent data frames carry JSON strings. Decode each string and concatenate in order. Only `[DONE]` confirms commit. Handle ordinary JSON validation errors before opening the stream, named error events after opening, and premature EOF.

```text
data: {"session_id":"c7bd7357-189d-40ad-8b44-2dd17187020e"}

data: "Hello"

data: [DONE]

```

| Code | Meaning |
| --- | --- |
| 1000 | Success |
| 2001 / 2002 / 2004 | Invalid input or conflicting retry / registered email / incorrect credentials |
| 2006 / 2009 | Invalid token (HTTP 401) / absent or inaccessible session |
| 2011 / 2012 | Busy or rate limited / document limit |
| 4001 / 5003 | Request failed / model failed |

## Persistence and limits

A transaction locks the session while restoring context, generating and writing the result. `users`, `sessions`, `messages`, `chat_contexts` and `chat_requests` store accounts, session titles, history, SDK snapshots and retry outcomes. The process accepts up to 64 simultaneous turns, eight per user and four per session. The model and retrieval share a 120-second request deadline. Database locks and cleanup can affect elapsed time. Answers are limited to 512 KiB and snapshots to 8 MiB.

Reusing a UUID for the same question and mode replays a committed result. New-session IDs derive from the account and request UUID. Follow-up deduplication is scoped to the session. A model failure commits the question and a failed outcome. A fresh attempt needs a new UUID. A disconnect observed before commit rolls the turn back. With an uncertain network outcome, retry with the original UUID.

Uploads accept nonempty UTF-8 `.md`, `.txt` and valid `.json` files. Limits are 256 KiB per file, 32 files and 1 MiB per account. Files use SHA-256 names under `server/uploads/<owner digest>/`. Identical content with the same extension reuses the file. Restrict filesystem access, keep uploads outside the web root and share the volume across replicas.

Retrieval splits at 1,000 characters with up to 200 characters of overlap, embeds batches of ten and returns up to five cosine-similarity matches. Each process caches document vectors for ten minutes with a 64 MiB size budget. Retrieval can return irrelevant text. Verify important answers against source documents.

## Verification

Run `pnpm check:server` for Biome, TypeScript, offline tests and Rollup. Run `pnpm --filter server build:watch` to rebuild on changes. Use `pnpm start` after building.

```sh
MYSQL_HOST=127.0.0.1 MYSQL_PORT=3306 MYSQL_USER=test_runner pnpm test:integration
```

Supply `MYSQL_PASSWORD` in the environment. The suite creates and drops a randomly named `yukino_test_*` database and uses temporary files and a local model fixture. Grant the test account database creation and deletion privileges on a disposable instance. It exercises real HTTP, authentication, uploads, isolation, idempotent replay, model failure and cancellation. It does not require paid model credentials.
