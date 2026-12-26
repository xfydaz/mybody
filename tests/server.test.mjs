import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { request } from "node:http";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
test("server mode binds setup, origin, HTTPS and cookies to one host", async (t) => {
  const data = mkdtempSync(join(tmpdir(), "hub-server-")),
    invite = randomUUID(),
    host = "home.example.test",
    origin = "https://" + host;
  const proc = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      "34320",
    ],
    {
      env: {
        ...process.env,
        HUB_ROOT: data,
        HUB_ORIGIN: origin,
        HUB_SETUP_CODE: invite,
        NEXT_TELEMETRY_DISABLED: "1",
      },
      stdio: "inherit",
    },
  );
  t.after(async () => {
    if (proc.exitCode === null) {
      const closed = once(proc, "exit");
      proc.kill();
      await closed;
    }
    rmSync(data, { recursive: true, force: true });
  });
  const call = (op, body, headers = {}) =>
    new Promise((resolve, reject) => {
      const req = request(
        {
          hostname: "127.0.0.1",
          port: 34320,
          path: "/api/" + op,
          method: body ? "POST" : "GET",
          headers: {
            host,
            origin,
            "x-forwarded-proto": "https",
            "x-hub": "1",
            "content-type": "application/json",
            ...headers,
          },
        },
        (res) => {
          let text = "";
          res.on("data", (c) => (text += c));
          res.on("end", () =>
            resolve({
              status: res.statusCode,
              cookie: res.headers["set-cookie"]?.[0],
              text,
            }),
          );
        },
      );
      req.on("error", reject);
      req.end(body ? JSON.stringify(body) : undefined);
    });
  for (let i = 0; i < 60; i++) {
    try {
      await call("state");
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 150));
    }
  }
  const before = await call("state");
  assert.deepEqual(JSON.parse(before.text), { setup: true, invite: true });
  assert.equal(
    (await call("state", null, { host: "127.0.0.1:34320" })).status,
    403,
  );
  assert.equal(
    (await call("state", null, { "x-forwarded-proto": "http" })).status,
    403,
  );
  const owner = { name: "小林", password: randomUUID() };
  assert.equal((await call("setup", owner)).status, 403);
  assert.equal(
    (
      await call(
        "setup",
        { ...owner, invite },
        { origin: "https://somewhere.example" },
      )
    ).status,
    403,
  );
  const setup = await call("setup", { ...owner, invite });
  assert.equal(setup.status, 200);
  assert.match(setup.cookie, /Secure/i);
  assert.match(setup.cookie, /HttpOnly/i);
  const signed = await call("state", null, {
    cookie: setup.cookie.split(";")[0],
  });
  assert.equal(JSON.parse(signed.text).user, owner.name);
  assert(!signed.text.includes(invite));
  assert.equal((await call("setup", { ...owner, invite })).status, 409);
});
