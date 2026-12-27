import { claudeConfigured } from "@/lib/runDemo";
import { getKv, redisConfigured } from "@/lib/kv";
import { caseKey, seal, unseal } from "@/lib/seal";

export async function GET() {
  const claude = claudeConfigured();
  try {
    if (!redisConfigured()) return Response.json({ claude, storage: "memory" });
    if (!caseKey()) return Response.json({ claude, storage: "key" });
    const key = "bb:probe:" + crypto.randomUUID();
    const backend = getKv();
    await backend.set(key, seal(key), 30000);
    const value = await backend.get(key);
    await backend.del(key);
    if (!value || unseal(value) !== key) throw Error();
    return Response.json({ claude, storage: "redis" });
  } catch {
    return Response.json({ claude, storage: "unavailable" });
  }
}
