import { model } from "@/lib/ai";
import { saiResponse } from "@/lib/sai-agent";

export const maxDuration = 30;

export async function POST(req: Request): Promise<Response> {
  return saiResponse(model, await req.json().catch(() => null));
}
