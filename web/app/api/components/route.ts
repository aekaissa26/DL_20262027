import { proxyGet } from "@/lib/backend";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  return proxyGet("/api/v1/components");
}
