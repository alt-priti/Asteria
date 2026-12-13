import { createHash } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import { databaseUrl, db } from "@/db";
import { skyItems } from "@/db/schema";
import { itemKey, parseItem } from "@/sky/model";

export const dynamic = "force-dynamic";

// A fresh checkout may not have run `drizzle-kit push` yet. Creating the
// private table on first use is idempotent and keeps names saveable.
let ready: Promise<unknown> | undefined;
function ensureSchema() {
  if (!databaseUrl()) return Promise.reject(new Error("No database configured"));
  ready ??= db.execute(sql`
    CREATE TABLE IF NOT EXISTS sky_items (
      owner varchar(64) NOT NULL,
      item_key varchar(48) NOT NULL,
      item jsonb NOT NULL,
      updated_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (owner, item_key)
    )`).catch(error => { ready = undefined; throw error; });
  return ready;
}

function response(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

async function sky(request: Request) {
  // The capability is a random, per-browser 256-bit secret. Do not store it
  // in plaintext, accept it in URLs or fall back to a shared guest profile.
  const token = request.headers.get("authorization")?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  if (!token) return response({ error: "A sky key is required." }, 401);
  const owner = createHash("sha256").update(token).digest("hex");
  try {
    await ensureSchema();
    if (request.method === "GET") {
      const rows = await db.select({ item: skyItems.item }).from(skyItems)
        .where(eq(skyItems.owner, owner)).orderBy(desc(skyItems.updatedAt));
      return response(rows.map(row => row.item));
    }
    if (!request.headers.get("content-type")?.startsWith("application/json")) {
      return response({ error: "JSON required." }, 415);
    }
    const text = await request.text();
    if (text.length > 4096) return response({ error: "Item is too large." }, 413);
    let body: unknown;
    try { body = JSON.parse(text); } catch { return response({ error: "Malformed JSON." }, 400); }
    const item = parseItem(body);
    if (!item) return response({ error: "Invalid sky item." }, 400);
    const key = itemKey(item);
    if (request.method === "DELETE") {
      await db.delete(skyItems).where(and(eq(skyItems.owner, owner), eq(skyItems.itemKey, key)));
    } else {
      await db.insert(skyItems).values({ owner, itemKey: key, item })
        .onConflictDoUpdate({ target: [skyItems.owner, skyItems.itemKey], set: { item, updatedAt: new Date() } });
    }
    return response(item);
  } catch {
    return response({ error: "The sky library is temporarily unavailable." }, 503);
  }
}

export { sky as GET, sky as PUT, sky as DELETE };
