import assert from "node:assert/strict";
import test from "node:test";
import { readChatStream } from "../src/api/stream.ts";

function bytes(text: string) {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const byte of new TextEncoder().encode(text))
        controller.enqueue(Uint8Array.of(byte));
      controller.close();
    },
  });
}
test("fragmented UTF-8, CRLF, session metadata and JSON string deltas", async () => {
  const chunks: string[] = [];
  const result = await readChatStream(
    bytes(
      'data: {"session_id":"id"}\r\n\r\ndata: "雪"\n\ndata: "\\n[DONE]"\n\ndata: [DONE]\n\n',
    ),
    (text) => chunks.push(text),
  );
  assert.deepEqual(chunks, ["雪", "雪\n[DONE]"]);
  assert.deepEqual(result, {
    code: 1000,
    session_id: "id",
    answer: "雪\n[DONE]",
  });
});
test("only committed responses succeed", async () => {
  for (const payload of [
    'data: "partial"\n\n',
    "data: bad\n\ndata: [DONE]\n",
    "data: [DONE]\n",
  ])
    await assert.rejects(readChatStream(bytes(payload), () => {}));
  const result = await readChatStream(
    bytes(
      'data: "partial"\n\nevent: error\ndata: {"code":5003,"session_id":"id"}\n\n',
    ),
    () => {},
  );
  assert.deepEqual(result, { code: 5003, session_id: "id", answer: undefined });
});
