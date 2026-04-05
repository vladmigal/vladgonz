import { Hono } from "hono";
import { cors } from "hono/cors";
import type { Context } from "hono";
import { MongoClient } from "mongodb";
import type { Db } from "mongodb";

type Env = { MONGO_URI: string; CORS_ALLOWLIST?: string; ENV?: string };
type AppEnv = { Bindings: Env };

const LOCAL_DEV_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;

type EntryType = "core" | "posts";

function allowedCorsOrigin(origin: string, env: Env): string | null {
  if (env.ENV === "develop" && origin && LOCAL_DEV_ORIGIN.test(origin)) {
    return origin;
  }
  const allowed = corsAllowlist(env.CORS_ALLOWLIST);
  if (!origin || allowed.length === 0) return null;
  const normalized = origin.replace(/\/$/, "");
  return allowed.includes(normalized) ? origin : null;
}

function applyCorsHeaders(c: Context<AppEnv>): void {
  const origin = c.req.header("origin") ?? "";
  const allow = allowedCorsOrigin(origin, c.env);
  if (allow) {
    c.header("Access-Control-Allow-Origin", allow);
    c.header("Vary", "Origin", { append: true });
  }
}

/** .dev.vars / wrangler vars are always strings: comma-separated URLs or JSON array. */
function corsAllowlist(raw: string | undefined): string[] {
  const s = raw?.trim();
  if (!s) return [];
  try {
    const parsed: unknown = JSON.parse(s);
    if (Array.isArray(parsed)) {
      return parsed.map((x) => String(x).trim().replace(/\/$/, "")).filter(Boolean);
    }
  } catch {
    /* comma-separated */
  }
  return s
    .split(",")
    .map((x) => x.trim().replace(/\/$/, ""))
    .filter(Boolean);
}

const app = new Hono<AppEnv>();

type DbResult<T> = { ok: true; data: T } | { ok: false; reason: "no_uri" };

/**
 * Cloudflare Workers must not reuse one MongoClient across requests (connection pool
 * callbacks cross request isolates → hangs, 500 "never generate a response", missing CORS).
 */
async function withEntriesDb<T>(env: Env, fn: (db: Db) => Promise<T>): Promise<DbResult<T>> {
  const uri = env.MONGO_URI?.trim();
  if (!uri) return { ok: false, reason: "no_uri" };
  const client = new MongoClient(uri, { maxPoolSize: 1 });
  try {
    await client.connect();
    return { ok: true, data: await fn(client.db("entries")) };
  } finally {
    await client.close();
  }
}

app.onError((err, c) => {
  console.error(err);
  applyCorsHeaders(c);
  return c.json({ error: "Internal Server Error" }, 500);
});

app.use(
  "*",
  cors({
    origin: (origin, c) => allowedCorsOrigin(origin, c.env),
  })
);

function requiredEntryType(c: Context<AppEnv>): EntryType | null {
  const t = c.req.query("type");
  if (t === "core" || t === "posts") return t;
  return null;
}

app.get("/posts", async (c) => {
  const entryType = requiredEntryType(c);
  if (!entryType) return c.notFound();

  try {
    const r = await withEntriesDb(c.env, async (db) =>
      db
        .collection(entryType)
        .find({}, { projection: { title: 1, slug: 1, date: 1, content: 1 } })
        .sort({ date: -1 })
        .toArray()
    );
    if (!r.ok) {
      return c.json(
        { error: "MONGO_URI is not set. Use MONGO_URI=... in .dev.vars or wrangler secret put MONGO_URI." },
        503
      );
    }
    return c.json(r.data);
  } catch (e) {
    console.error(e);
    return c.json({ error: "Database request failed" }, 502);
  }
});

app.get("/posts/:slug", async (c) => {
  const entryType = requiredEntryType(c);
  if (!entryType) return c.notFound();

  try {
    const r = await withEntriesDb(c.env, (db) =>
      db.collection(entryType).findOne({ slug: c.req.param("slug") })
    );
    if (!r.ok) {
      return c.json(
        { error: "MONGO_URI is not set. Use MONGO_URI=... in .dev.vars or wrangler secret put MONGO_URI." },
        503
      );
    }
    if (!r.data) return c.notFound();
    return c.json(r.data);
  } catch (e) {
    console.error(e);
    return c.json({ error: "Database request failed" }, 502);
  }
});

export default app;