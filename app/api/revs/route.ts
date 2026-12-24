import { createHash } from "node:crypto";

// The shared count of how many times visitors have revved Rosso, kept in Upstash Redis.
// Vercel sets the two KV_ variables; previews and local runs keep counts of their own.

export const dynamic = "force-dynamic";

const TOTAL = `revs:${process.env.VERCEL_ENV ?? "local"}`;
const MAX_BATCH = 20; // revs in one request; lib/revs.ts sends no more
const PER_MINUTE = 120; // revs one visitor can add

async function redis(...commands: (string | number)[][]): Promise<unknown[]> {
  const { KV_REST_API_URL: url, KV_REST_API_TOKEN: token } = process.env;
  if (!url || !token) throw new Error("KV_REST_API_URL and KV_REST_API_TOKEN are not set");
  const res = await fetch(`${url}/pipeline`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
    body: JSON.stringify(commands),
    cache: "no-store",
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) throw new Error(`Redis answered ${res.status}`);
  const rows = (await res.json()) as { result?: unknown; error?: string }[];
  return rows.map((r) => {
    if (r.error) throw new Error(r.error);
    return r.result;
  });
}

// The visitor's limit for this minute. The address is hashed with a secret and gone in a minute.
function limitKey(req: Request) {
  const ip = req.headers.get("x-real-ip") ?? "unknown";
  const who = createHash("sha256").update(`${ip}${process.env.KV_REST_API_TOKEN}`).digest("hex").slice(0, 24);
  return `${TOTAL}:by:${who}:${Math.floor(Date.now() / 60_000)}`;
}

async function answer(total: () => Promise<unknown>, cache: string): Promise<Response> {
  try {
    return Response.json({ total: Number((await total()) ?? 0) }, { headers: { "cache-control": cache } });
  } catch (e) {
    console.error("rev counter:", e);
    return Response.json({ error: "unavailable" }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}

export function GET(): Promise<Response> {
  return answer(async () => (await redis(["GET", TOTAL]))[0], "public, s-maxage=5");
}

export async function POST(req: Request): Promise<Response> {
  const n = ((await req.json().catch(() => null)) as { n?: unknown } | null)?.n;
  if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > MAX_BATCH) {
    return Response.json({ error: `n must be a whole number from 1 to ${MAX_BATCH}` }, { status: 400 });
  }
  return answer(async () => {
    const key = limitKey(req);
    const [used] = await redis(["INCRBY", key, n], ["EXPIRE", key, 60]);
    // past the limit the revs are not counted, and the visitor gets the true total back
    return (await redis(Number(used) > PER_MINUTE ? ["GET", TOTAL] : ["INCRBY", TOTAL, n]))[0];
  }, "no-store");
}
