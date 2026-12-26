// Run against a separate local Next.js process with a temporary database.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import sharp from "sharp";
import { blank } from "../src/lib/model.ts";
import { once } from "node:events";
test("private local workspace", async (t) => {
  const root = fs.mkdtempSync(path.join(tmpdir(), "hub-")),
    data = path.join(root, "data");
  const origin = "http://127.0.0.1:34319";
  const proc = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      "34319",
    ],
    {
      env: { ...process.env, HUB_ROOT: data, NEXT_TELEMETRY_DISABLED: "1" },
      stdio: "inherit",
    },
  );
  t.after(async () => {
    if (proc.exitCode === null) {
      const closed = once(proc, "exit");
      proc.kill();
      await closed;
    }
    fs.rmSync(root, { recursive: true, force: true });
  });
  let cookie = "";
  const call = async (op, body, headers = {}) => {
    const file = body instanceof FormData;
    return fetch(origin + "/api/" + op, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        origin,
        "x-hub": "1",
        cookie,
        ...(file ? {} : { "content-type": "application/json" }),
        ...headers,
      },
      body: file ? body : JSON.stringify(body),
    });
  };
  async function ok(op, body) {
    const r = await call(op, body);
    const value = await r.json();
    assert.equal(r.status, 200, op + JSON.stringify(value.error));
    return value;
  }
  for (let n = 0; n < 60; n++) {
    if (proc.exitCode !== null) throw Error("test server failed");
    try {
      await fetch(origin);
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 220));
    }
  }
  const account = { name: "local-user", password: randomUUID() };
  assert.deepEqual(await ok("state"), { setup: true });
  assert.equal((await call("save", {})).status, 401);
  assert.equal(
    (await call("setup", account, { origin: "http://invalid.local" })).status,
    403,
  );
  const init = await call("setup", account);
  assert.equal(init.status, 200);
  cookie = init.headers.get("set-cookie").split(";")[0];
  assert.equal((await call("setup", account)).status, 409);
  const project = await ok("save", { ...blank("project"), title: "项目甲" });
  const note = await ok("save", {
    ...blank("note"),
    title: "晨间记录",
    project: project.id,
    body: "写下晨间随笔",
  });
  for (const q of ["晨", "晨间", "晨间随笔"])
    assert.deepEqual(await ok("search?q=" + encodeURIComponent(q)), [note.id]);
  const version = await ok("save", { ...note, body: "第 2 版" });
  assert.equal((await call("save", note)).status, 409);
  assert.equal((await ok("history/" + note.id))[0].body, note.body);
  assert.equal(
    (
      await call("save", {
        ...blank("bookmark"),
        title: "x",
        url: "javascript:void(0)",
      })
    ).status,
    400,
  );
  let task = await ok("save", {
    ...blank("task", "2026-12-31"),
    title: "任务",
    repeat: "每天",
  });
  await ok("save", { ...task, done: true });
  assert((await ok("state")).items.some((x) => x.date === "2027-01-01"));
  const form = new FormData();
  form.append(
    "photo",
    new Blob([
      await sharp({
        create: { width: 12, height: 12, channels: 3, background: "red" },
      })
        .png()
        .toBuffer(),
    ]),
    "test.png",
  );
  const photo = await ok("upload", form);
  assert.equal(
    (await call("photo/" + photo.id + "?thumb")).headers.get("content-type"),
    "image/webp",
  );
  assert.equal(
    (await call("photo/" + photo.id, undefined, { cookie: "" })).status,
    401,
  );
  await ok("trash", version);
  const current = (await ok("state")).items.find((r) => r.id === note.id);
  assert(current.deleted);
  await ok("restore", current);
  const { stamp } = await ok("backup", {});
  const restored = path.join(root, "copy");
  execFileSync(
    process.execPath,
    ["scripts/restore.mjs", path.join(data, "backups", stamp)],
    { env: { ...process.env, HUB_ROOT: restored } },
  );
  const sql = new DatabaseSync(path.join(restored, "hub.sqlite"), {
    readOnly: true,
  });
  assert.equal(sql.prepare("SELECT count(*) n FROM sessions").get().n, 0);
  assert.equal(sql.prepare("SELECT count(*) n FROM records").get().n, 5);
  sql.close();
  assert(fs.existsSync(path.join(restored, "images", photo.id)));
  const demo = { today: "2026-12-26", remove: false };
  assert.equal((await ok("examples", demo)).added, 18);
  assert.equal((await ok("examples", demo)).added, 0);
  const demoState = await ok("state");
  assert.equal(demoState.examples.length, 18);
  const sample = demoState.items.find(
    (x) => demoState.examples.includes(x.id) && x.kind === "note",
  );
  await ok("save", { ...sample, title: "保留已修改的示例" });
  await ok("examples", { ...demo, remove: true });
  const clean = await ok("state");
  assert.equal(clean.examples.length, 0);
  assert(clean.items.some((x) => x.id === sample.id && x.title === "保留已修改的示例"));
  assert(clean.items.some((x) => x.id === note.id));
  const server = { provider: "custom", model: "sample-model" };
  const configured = await ok("providers", {
    ...server, url: "https://example.com/v1", key: "test-only",
  });
  assert(configured.custom.ready);
  assert(!JSON.stringify(configured).includes("test-only"));
  const changed = await call("providers", { ...server, url: "https://example.org/v1" });
  assert.equal(changed.status, 400);
  await ok("logout", {});
  assert.deepEqual(await ok("state"), { setup: false });
  assert.equal((await call("login", account)).status, 200);
});
