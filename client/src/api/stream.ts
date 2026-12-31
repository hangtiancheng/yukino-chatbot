export async function readChatStream(
  body: ReadableStream<Uint8Array>,
  onChunk: (content: string) => void,
) {
  const reader = body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let buffer = "";
  let answer = "";
  let session_id: string | undefined;
  let failed = false;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) throw new Error("Incomplete chat stream");
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const raw of lines) {
        const line = raw.replace(/\r$/, "");
        if (!line || line.startsWith(":")) continue;
        if (line === "event: error") {
          failed = true;
          continue;
        }
        if (!line.startsWith("data:"))
          throw new Error("Unexpected stream event");
        const payload = line.slice(5).trimStart();
        if (payload === "[DONE]") {
          if (failed || !answer.trim()) throw new Error("Invalid completion");
          return { code: 1000, session_id, answer };
        }
        const data = JSON.parse(payload);
        if (failed) {
          if (typeof data?.code !== "number" || data.code === 1000)
            throw new Error("Invalid error event");
          return {
            code: data.code as number,
            session_id:
              typeof data.session_id === "string" ? data.session_id : undefined,
            answer: undefined,
          };
        }
        if (typeof data === "string") {
          answer += data;
          onChunk(answer);
        } else if (
          !answer &&
          !session_id &&
          typeof data?.session_id === "string"
        ) {
          session_id = data.session_id;
        } else throw new Error("Invalid chat event");
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}
