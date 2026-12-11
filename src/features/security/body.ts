/** Read a bounded webhook body without trusting the Content-Length header. */
export async function readBoundedText(request: Request, maxBytes: number) {
  if (Number(request.headers.get("content-length")) > maxBytes) return null;
  if (!request.body) return "";
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  const parts: string[] = [];
  let size = 0;
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) return parts.join("") + decoder.decode();
      size += next.value.byteLength;
      if (size > maxBytes) {
        // Cancelling a Web Stream can wait on the client, so do not hold the response open.
        void reader.cancel().catch(() => undefined);
        return null;
      }
      parts.push(decoder.decode(next.value, { stream: true }));
    }
  } finally { reader.releaseLock(); }
}
