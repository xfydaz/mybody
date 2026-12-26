import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { join, resolve } from "node:path";
import { mkdirSync } from "node:fs";
import { desc, eq } from "drizzle-orm";
import {
  sqliteTable,
  text,
  integer,
  QueryBuilder,
} from "drizzle-orm/sqlite-core";
import { z } from "zod";
import { names, nextDate, type Entry } from "./model";
export const root = resolve(
  process.env.HUB_ROOT ||
    (process.platform === "win32" && process.env.LOCALAPPDATA
      ? join(process.env.LOCALAPPDATA, "MyBody", "data")
      : "data"),
);
let connection: DatabaseSync;
export function db() {
  if (connection) return connection;
  mkdirSync(join(root, "images"), { recursive: true });
  const sql = new DatabaseSync(join(root, "hub.sqlite"));
  sql.exec(`PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS owner(id INTEGER PRIMARY KEY CHECK(id=1),name TEXT,pass TEXT,prefs TEXT DEFAULT '{}');
 CREATE TABLE IF NOT EXISTS drafts(key TEXT PRIMARY KEY,body TEXT);
 CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,expires INTEGER);
 CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY,kind TEXT NOT NULL,content TEXT NOT NULL,updated INTEGER NOT NULL,deleted INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS history(id INTEGER PRIMARY KEY,item TEXT REFERENCES records(id) ON DELETE CASCADE,content TEXT,updated INTEGER);
 CREATE INDEX IF NOT EXISTS ix_history ON history(item,updated);
 CREATE VIRTUAL TABLE IF NOT EXISTS lookup USING fts5(id UNINDEXED,words,tokenize='trigram');
 PRAGMA user_version=1;`);
  connection = sql;
  return sql;
}
export class Problem extends Error {
  constructor(
    msg: string,
    public status = 400,
  ) {
    super(msg);
  }
}
export function transaction<T>(fn: () => T): T {
  const sql = db();
  sql.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    sql.exec("COMMIT");
    return result;
  } catch (e) {
    sql.exec("ROLLBACK");
    throw e;
  }
}
const records = sqliteTable("records", {
  id: text(),
  kind: text(),
  content: text(),
  updated: integer(),
  deleted: integer(),
});
function read(id?: string): Entry[] {
  const q = new QueryBuilder()
    .select({
      content: records.content,
      updated: records.updated,
      deleted: records.deleted,
    })
    .from(records)
    .where(id ? eq(records.id, id) : undefined)
    .orderBy(desc(records.updated))
    .toSQL();
  return db()
    .prepare(q.sql)
    .all(...(q.params as string[]))
    .map((r) => ({
      ...JSON.parse(String(r.content)),
      updated: r.updated,
      deleted: r.deleted,
    }));
}
export const list = () => read();
export function one(id: string) {
  const v = read(id)[0];
  if (!v) throw new Problem("记录不存在", 404);
  return v;
}
const kind = z.enum(
  Object.keys(names) as [keyof typeof names, ...(keyof typeof names)[]],
);
const short = z.string().max(400);
const id = z.uuid();
const fields = z.record(
  z.string().min(1).max(60),
  z.array(z.string().min(1).max(60)).max(36),
);
export const preferences = z.object({
  provider: z.enum(["ollama", "deepseek", "openai", "custom"]).optional(),
  tagStyle: z.enum(["soft", "outline", "flag", "dot"]).optional(),
  motion: z.boolean().optional(),
  site: z.string().trim().min(1).max(20).optional(),
  fields: fields.optional(),
  layouts: z
    .record(
      short,
      z.object({
        order: z.array(kind),
        hide: z.array(kind),
        wide: z.array(kind),
      }),
    )
    .optional(),
  model: short.optional(),
  prompt: z.string().max(6000).optional(),
});
export const messages = z
  .array(
    z.object({
      role: z.enum(["user", "assistant"]),
      content: z.string().max(100000),
    }),
  )
  .max(200);
export const schema = z.object({
  kind,
  id: id.or(z.literal("")),
  title: z.string().trim().min(1).max(180),
  body: z.string().max(300000),
  date: z.iso.date().or(z.literal("")),
  time: short,
  tags: short,
  url: z.url({ protocol: /^https?$/ }).or(z.literal("")),
  project: id.or(z.literal("")),
  group: short,
  done: z.boolean(),
  progress: z.number().int().min(0).max(100),
  pin: z.boolean(),
  priority: short,
  mood: short,
  weather: short,
  repeat: z.enum(["", "每天", "每周", "每月"]),
  photos: z.array(id).max(60),
  extra: z.record(short, z.string().max(10000)),
  messages,
  updated: z.number().int(),
  deleted: z.number().int(),
});
export function write(input: Entry, upload = false) {
  const v = schema.parse(input);
  if (v.kind === "bookmark" && !v.url) throw new Problem("请填写网址");
  if ((v.kind === "event" || v.kind === "diary" || v.repeat) && !v.date)
    throw new Problem("请填写日期");
  const prev = v.id ? one(v.id) : null;
  if (
    prev &&
    (prev.updated !== v.updated || prev.deleted || prev.kind !== v.kind)
  )
    throw new Problem("记录已变化，请刷新页面后再操作", 409);
  if (v.kind === "image" && !prev && !upload) throw new Problem("请先上传图片");
  if (prev && ["note", "diary", "project"].includes(v.kind)) {
    db()
      .prepare("INSERT INTO history(item,content,updated) VALUES(?,?,?)")
      .run(v.id, JSON.stringify(prev), prev.updated);
    db()
      .prepare(
        "DELETE FROM history WHERE item=? AND id NOT IN (SELECT id FROM history WHERE item=? ORDER BY id DESC LIMIT 30)",
      )
      .run(v.id, v.id);
  }
  v.id ||= randomUUID();
  v.updated = Math.max(Date.now(), v.updated + 1);
  v.deleted = 0;
  db()
    .prepare(
      "INSERT INTO records(id,kind,content,updated) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET content=excluded.content, updated=excluded.updated",
    )
    .run(v.id, v.kind, JSON.stringify(v), v.updated);
  db().prepare("DELETE FROM lookup WHERE id=?").run(v.id);
  db()
    .prepare("INSERT INTO lookup(id,words) VALUES (?,?)")
    .run(
      v.id,
      [
        v.title,
        v.body,
        v.tags,
        v.group,
        v.url,
        v.mood,
        v.weather,
        ...Object.values(v.extra),
        ...v.messages.map((m) => m.content),
      ].join(" "),
    );
  if (prev && v.kind === "task" && !prev.done && v.done && v.repeat) {
    const next = nextDate(v.date, v.repeat);
    if (
      !list().some(
        (x) =>
          !x.deleted &&
          x.kind === "task" &&
          x.title === v.title &&
          x.date === next &&
          x.project === v.project,
      )
    )
      write({ ...v, id: "", updated: 0, date: next, done: false });
  }
  return v;
}
export function search(term: string) {
  const match = Array.from(term).length >= 3;
  return db()
    .prepare(
      "SELECT id FROM lookup WHERE " +
        (match ? "lookup MATCH ?" : "instr(lower(words),lower(?)) > 0"),
    )
    .all(match ? '"' + term.replaceAll('"', '""') + '"' : term)
    .map((x) => x.id);
}
// A stable assignment per category, including categories from older databases.
export function palette(entries: Entry[]) {
  const sql = db();
  sql.exec(
    "CREATE TABLE IF NOT EXISTS palette (name TEXT PRIMARY KEY,hue INTEGER NOT NULL)",
  );
  const map = new Map(
    sql
      .prepare("SELECT name,hue FROM palette")
      .all()
      .map((x) => [String(x.name), Number(x.hue)]),
  );
  const colors = [155, 24, 218, 275, 46, 343, 187, 98, 247, 314, 66, 5];
  const labels = Array.from(
    new Set(entries.map((v) => v.group).filter(Boolean)),
  ).sort();
  for (const name of labels) {
    if (map.has(name)) continue;
    const i = map.size;
    const hue = i < colors.length ? colors[i] : Math.round(i * 137.508) % 360;
    sql.prepare("INSERT OR IGNORE INTO palette VALUES(?,?)").run(name, hue);
    map.set(name, hue);
  }
  return Object.fromEntries(map);
}
