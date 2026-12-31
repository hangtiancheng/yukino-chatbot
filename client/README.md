# Yukino Chatbot web client

[Workspace setup](../README.md#quick-start) · [API reference](../server/README.md#api)

React 19 and Tailwind CSS 4 power the responsive chat interface. TanStack Query manages sessions and message history. Jotai stores the sign-in state, theme and chat mode. Streamdown renders assistant Markdown. User input is displayed as plain text.

## Development

Run these commands from the repository root after the [initial setup](../README.md#quick-start).

| Command              | Purpose                                                                 |
| -------------------- | ----------------------------------------------------------------------- |
| `pnpm dev`           | Start the API and Vite together                                         |
| `pnpm dev:client`    | Start Vite alone at `http://localhost:5173`                             |
| `pnpm check:client`  | Check formatting and lint, test the stream parser, type-check and build |
| `pnpm format:client` | Apply Prettier with the Tailwind plugin                                 |
| `pnpm build:client`  | Build `client/dist`                                                     |
| `pnpm preview`       | Preview a local production build                                        |

Vite proxies `/api/v1` to `http://127.0.0.1:8088`. To use another API, run `API_ORIGIN=http://127.0.0.1:9000 pnpm dev:client`. Use HTTPS or localhost for browser features such as `crypto.randomUUID()`. Keep provider credentials on the server.

## Using chat

Sign in or register with an email and password. Open **AI chat** in the menu. The first question creates a session. Choose **Chat** for a normal response or upload a document and select **Chat with RAG** for retrieval. Uploads belong to the account across sessions. Use a UTF-8 Markdown, text or JSON file up to 256 KiB. See [collection limits](../server/README.md#persistence-and-limits).

- Press Enter to send and Shift+Enter for a new line. Confirming an IME composition keeps the draft intact.
- Enable **Streaming** to see the answer as it arrives. The client requires the final `[DONE]` event. After an interruption, check history before resending.
- Use **Sync history** to fetch a session again. On narrow screens, the panel button opens **Chat history**. Close it with the close button, Escape or a tap on the backdrop.
- Choose light, dark or system appearance. English strings live in `src/i18n/locales/en.json`.
- Sign out from the menu to remove the bearer token from local storage and clear the query cache. Other tabs reload when the token changes.

## Production routing

Serve `client/dist` at the site root. Configure HTTPS and preserve the API path. Example nginx locations inside the site's server block follow.

```nginx
location /api/v1/ {
    proxy_pass http://127.0.0.1:8088;
    proxy_http_version 1.1;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_buffering off;
    proxy_read_timeout 150s;
}

location / {
    try_files $uri $uri/ /index.html;
}
```

Enable `TRUST_PROXY=true` only when the API is reachable exclusively through that trusted proxy. Keep database data, uploads, configuration and SDK files outside the public directory.

## Browser checks

Test registration, sign-in, menu and chat at 320 and 390 CSS pixels wide, in landscape, and at desktop widths. Check that long titles truncate, code blocks scroll within messages, and the composer stays usable with the keyboard open. Send a normal question and a streamed follow-up, switch sessions, refresh history and sign out. Verify that a second account sees only its own sessions. Test an expired token and an interrupted stream as well.
