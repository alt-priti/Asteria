import { databaseUrl, db } from "@/db";
import { sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!databaseUrl()) {
    // The sky still works locally without a database; naming simply stays on
    // this device. Report that clearly instead of failing the health check.
    return Response.json({ ok: true, database: "not-configured" });
  }
  try {
    await db.execute(sql`select 1`);
    return Response.json({ ok: true, database: "connected" });
  } catch {
    return Response.json({ ok: false, database: "unavailable" }, { status: 500 });
  }
}
