import { ApiError, ApiErrorKind, ExplainRequest, StreamMeta } from "./types";

export interface StreamHandlers {
  onMeta?: (meta: StreamMeta) => void;
  onToken?: (text: string) => void;
  onDone?: (latencyMs: number) => void;
}

interface StreamOptions {
  /** Max wait for the first byte (retrieval + LLM start). */
  firstByteMs?: number;
  /** Max silence between chunks. The backend pings every 15 s. */
  idleMs?: number;
}

function kindFromStatus(status: number): ApiErrorKind {
  if (status === 404) return "not_found";
  if (status === 504) return "timeout";
  if (status >= 400 && status < 500) return "bad_request";
  return "server";
}

/**
 * POSTs to our Next.js proxy and parses the Server-Sent Events stream.
 * Resolves when the stream ends; rejects with ApiError on failure;
 * resolves silently if `signal` is aborted (newer request replaced this one).
 */
export async function streamExplanation(
  payload: ExplainRequest,
  handlers: StreamHandlers,
  signal: AbortSignal,
  { firstByteMs = 60_000, idleMs = 45_000 }: StreamOptions = {},
): Promise<void> {
  const ctl = new AbortController();
  const forwardAbort = () => ctl.abort();
  signal.addEventListener("abort", forwardAbort);

  let timedOut = false;
  let timer = setTimeout(() => { timedOut = true; ctl.abort(); }, firstByteMs);
  const resetIdle = () => {
    clearTimeout(timer);
    timer = setTimeout(() => { timedOut = true; ctl.abort(); }, idleMs);
  };

  const dispatch = (block: string) => {
    let event = "message";
    const data: string[] = [];
    for (const line of block.split("\n")) {
      if (!line || line.startsWith(":")) continue; // keep-alive comment
      if (line.startsWith("event:")) event = line.slice(6).trim();
      else if (line.startsWith("data:")) data.push(line.slice(5).trimStart());
    }
    if (data.length === 0) return;
    const json = JSON.parse(data.join("\n"));
    switch (event) {
      case "meta": handlers.onMeta?.(json as StreamMeta); break;
      case "token": if (json.text) handlers.onToken?.(json.text as string); break;
      case "done": handlers.onDone?.(Number(json.latency_ms) || 0); break;
      case "error": throw new ApiError("server", json.message ?? "Server error");
    }
  };

  try {
    const res = await fetch("/api/explain", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: ctl.signal,
    });

    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const j = await res.json();
        if (typeof j.detail === "string") detail = j.detail;
        else if (Array.isArray(j.detail)) detail = "Invalid request";
      } catch { /* not JSON */ }
      throw new ApiError(kindFromStatus(res.status), detail, res.status);
    }
    if (!res.body) throw new ApiError("server", "Empty response from server");

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      resetIdle();
      buffer = (buffer + decoder.decode(value, { stream: true })).replace(/\r\n/g, "\n");
      let sep: number;
      while ((sep = buffer.indexOf("\n\n")) >= 0) {
        dispatch(buffer.slice(0, sep));
        buffer = buffer.slice(sep + 2);
      }
    }
    if (buffer.trim()) dispatch(buffer);
  } catch (err) {
    if (signal.aborted) return; // replaced by a newer request: not an error
    if (timedOut) throw new ApiError("timeout", "The tutor took too long to answer");
    if (err instanceof ApiError) throw err;
    throw new ApiError("network", "Cannot reach the server");
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", forwardAbort);
  }
}
