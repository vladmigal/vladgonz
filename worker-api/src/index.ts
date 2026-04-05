import { Hono } from "hono";
import type { Context } from "hono";
import { MongoClient } from "mongodb";
import type { Db } from "mongodb";

type Env = { MONGO_URI: string };
type AppEnv = { Bindings: Env };

type EntryType = "core" | "posts";

const app = new Hono<AppEnv>();
let client: MongoClient | undefined;

function requiredEntryType(c: Context<AppEnv>): EntryType | null {
  const t = c.req.query("type");
  if (t === "core" || t === "posts") return t;
  return null;
}

async function getDB(env: Env): Promise<Db | null> {
  const uri = env.MONGO_URI?.trim();
  if (!uri) return null;
  if (!client) client = new MongoClient(uri);
  return client.db("entries");
}

app.get("/posts", async (c) => {
  const entryType = requiredEntryType(c);
  if (!entryType) return c.notFound();

  const db = await getDB(c.env);
  if (!db) {
    return c.json(
      { error: "MONGO_URI is not set. Use MONGO_URI=... in .dev.vars or wrangler secret put MONGO_URI." },
      503
    );
  }
  const posts = await db
    .collection(entryType)
    .find({}, { projection: { title: 1, slug: 1, date: 1, content: 1 } })
    .sort({ date: -1 })
    .toArray();
  return c.json(posts);
});

app.get("/posts/:slug", async (c) => {
  const entryType = requiredEntryType(c);
  if (!entryType) return c.notFound();

  const db = await getDB(c.env);
  if (!db) {
    return c.json(
      { error: "MONGO_URI is not set. Use MONGO_URI=... in .dev.vars or wrangler secret put MONGO_URI." },
      503
    );
  }
  const post = await db.collection(entryType).findOne({ slug: c.req.param("slug") });
  if (!post) return c.notFound();
  return c.json(post);
});

export default app;