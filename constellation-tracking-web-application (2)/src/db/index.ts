import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

// The pool is created on first use, never at import time. During `next build`
// (for example on Vercel, where DATABASE_URL may not be exposed) no database
// connection is attempted, so routes can still be analysed and prerendered.
const globalForDb = globalThis as typeof globalThis & {
  __asteriaPool?: Pool;
  __asteriaDb?: NodePgDatabase;
};

export function databaseUrl() {
  return process.env.DATABASE_URL?.trim() || process.env.POSTGRES_URL?.trim() || "";
}

function createPool() {
  const url = databaseUrl();
  if (!url) throw new Error("DATABASE_URL is required");
  // Managed providers (Neon, Supabase, RDS) need TLS. Honour an explicit
  // sslmode in the URL; otherwise use TLS for non-local hosts only.
  const local = /(^|@)(localhost|127\.0\.0\.1|\[::1\])(:|\/)/.test(url);
  const ssl = /sslmode=(require|verify-ca|verify-full)/.test(url) || !local
    ? { rejectUnauthorized: false }
    : undefined;
  return new Pool({ connectionString: url, ssl, max: 5, idleTimeoutMillis: 30_000 });
}

export function getPool() {
  if (!globalForDb.__asteriaPool) globalForDb.__asteriaPool = createPool();
  return globalForDb.__asteriaPool;
}

export function getDb() {
  if (!globalForDb.__asteriaDb) globalForDb.__asteriaDb = drizzle(getPool());
  return globalForDb.__asteriaDb;
}

// Preserve the familiar `db.select(...)` API while deferring connection setup
// until a query actually runs. Any missing configuration therefore becomes a
// normal runtime error (handled by the API with a 503), not a build failure.
export const db = new Proxy({} as NodePgDatabase, {
  get(_target, property) {
    const client = getDb();
    const value = Reflect.get(client, property, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
