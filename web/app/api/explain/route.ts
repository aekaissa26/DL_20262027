import { BACKEND_URL, OFFLINE_MESSAGE } from "@/lib/backend";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Proxies the browser's question to FastAPI's SSE endpoint and pipes the stream back unchanged.
 * Same-origin for the browser => no CORS, and it works when the page is served over HTTPS
 * on a headset while the backend is plain HTTP on the PC.
 */
export async function POST(req: Request): Promise<Response> {
  const body = await req.text();

  let upstream: Response;
  try {
    upstream = await fetch(`${BACKEND_URL}/api/v1/explain-anatomy/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
      body,
      signal: req.signal, // user selected another part -> abort the backend call too
      cache: "no-store",
    });
  } catch {
    return Response.json({ detail: OFFLINE_MESSAGE }, { status: 502 });
  }

  if (!upstream.ok || !upstream.body) {
    const text = await upstream.text().catch(() => "");
    return new Response(text || JSON.stringify({ detail: `Backend error ${upstream.status}` }), {
      status: upstream.status || 502,
      headers: { "Content-Type": "application/json" },
    });
  }

  return new Response(upstream.body, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
