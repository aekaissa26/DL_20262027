// Server-side only: where the FastAPI backend lives.
export const BACKEND_URL = (process.env.BACKEND_URL ?? "http://127.0.0.1:8001").replace(/\/$/, "");

export const OFFLINE_MESSAGE = "Cannot reach the AI backend. Is uvicorn running on " + BACKEND_URL + "?";

/** Forward a non-streaming GET to the backend and return its JSON as-is. */
export async function proxyGet(path: string): Promise<Response> {
  try {
    const upstream = await fetch(`${BACKEND_URL}${path}`, { cache: "no-store" });
    const body = await upstream.text();
    return new Response(body, {
      status: upstream.status,
      headers: { "Content-Type": upstream.headers.get("Content-Type") ?? "application/json" },
    });
  } catch {
    return Response.json({ detail: OFFLINE_MESSAGE }, { status: 502 });
  }
}
