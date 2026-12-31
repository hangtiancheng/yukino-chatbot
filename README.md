# Yukino Chatbot

A React and Koa chat application backed by the Yukino Node SDK and MySQL. Users can run ordinary conversations or ask questions about uploaded documents. Both modes support a single JSON answer or streamed Markdown over server-sent events (SSE).

- [Server guide](server/README.md) covers configuration, storage, endpoints and integration tests.
- [Client guide](client/README.md) covers the interface, mobile checks and production routing.

## Quick start

Use Node.js 24.6 or later, pnpm 12.10.1, MySQL 8 and a chat provider. Redis is optional. This workspace installs the SDK from a sibling [yukino-code checkout](https://github.com/hangtiancheng/yukino-code). The tested SDK version is 0.0.31.

```sh
# From the yukino-chatbot repository root, if the SDK needs building
(cd ../yukino-code && pnpm install --frozen-lockfile && pnpm --filter @yukino.js/yukino build)

# Install and prepare the service
pnpm install --frozen-lockfile
cp server/.env.example server/.env
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

1. Put the generated value in `JWT_KEY` in `server/.env`. Keep that file private.
2. Create a fresh database and grant the application account table creation and read/write access. Set the matching `MYSQL_*` variables. Startup creates five InnoDB tables.
3. [Configure a Yukino provider](server/README.md#providers). Set its key in the service environment. Document retrieval also requires an embedding provider.
4. Run `pnpm dev`. Open [the web app](http://localhost:5173), sign up with an email and an 8–128 character password, then select **AI chat**. Vite forwards `/api/v1` to the API on port 8088.

**Breaking changes** — Use a fresh schema, fresh signing key and new accounts. Existing MD5 credentials, old table layouts and username-based upload directories are unsupported. Back up existing data separately. Re-upload documents through the app. The login body now uses `email`. The application supplies no migration or data deletion script.

## Try retrieval

Upload a UTF-8 file named `notes.md` containing “The winter field trip leaves from Pier 4 at 08:30.” Choose **Chat with RAG** and ask “Where do we meet for the field trip?” Try the same mode with a second account before uploading anything. An empty collection returns a local no-match response.

Retrieval sends document chunks and the question to the embedding endpoint and sends up to five selected chunks to the chat provider. Generated answers may quote the documents. Use providers suitable for the data.

## Workspace commands

Run commands from this directory. Use `pnpm` to list scripts.

| pnpm                                | Purpose                                         |
| ----------------------------------- | ----------------------------------------------- |
| `pnpm install --frozen-lockfile`    | Install locked dependencies                     |
| `pnpm dev`                          | Run both development servers                    |
| `pnpm dev:client` or `pnpm dev:web` | Run Vite                                        |
| `pnpm dev:server` or `pnpm dev:api` | Watch the API                                   |
| `pnpm format` or `pnpm fmt`         | Apply Prettier and Biome                        |
| `pnpm format:check`                 | Check formatting                                |
| `pnpm lint` / `pnpm lint:fix`       | Check or fix lint issues                        |
| `pnpm typecheck` or `pnpm type`     | Check TypeScript                                |
| `pnpm test`                         | Run offline tests with local provider fixtures  |
| `pnpm test:integration`             | Exercise the HTTP API against MySQL             |
| `pnpm build`                        | Produce both distribution directories           |
| `pnpm check` or `pnpm verify`       | Check formatting, lint, types, tests and builds |
| `pnpm check:fix` or `pnpm fix`      | Fix lint and formatting, then check             |
| `pnpm start`                        | Run the built API                               |
| `pnpm preview`                      | Preview the built client locally                |

Append `:client` or `:server` to `build`, `format`, `lint`, `typecheck`, `test` or `check` for one package. After rebuilding the sibling SDK, repeat the frozen install and verify the installed SDK with `pnpm test:server`.

## Deployment

Run `pnpm build`. Serve `client/dist` over HTTPS and proxy `/api/v1/` to the API without stripping the prefix or buffering streams. Route browser deep links to `index.html`. Run `pnpm start` with the installed Node dependencies, complete Yukino package and a writable service home. Persist MySQL and `server/uploads` separately. See the [proxy example](client/README.md#production-routing).

## License

[MIT](LICENSE) © hangtiancheng
