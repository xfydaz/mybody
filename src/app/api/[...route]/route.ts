import { palette } from "@/lib/db";
import { cloudChat, configure, publicConfigs } from "@/lib/cloud";
import { exampleIds, examples } from "@/lib/examples";
import { NextRequest, NextResponse } from "next/server";
import {
  randomBytes,
  scryptSync,
  timingSafeEqual,
  createHash,
} from "node:crypto";
import {
  readFileSync,
  writeFileSync,
  rmSync,
  existsSync,
  readdirSync,
} from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { z } from "zod";
import {
  db,
  one,
  list,
  preferences,
  messages,
  Problem,
  write,
  transaction,
  root,
  search,
} from "@/lib/db";
import { blank } from "@/lib/model";
import { snapshot } from "../../../../scripts/snapshot.mjs";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const random = () => randomBytes(32).toString("hex");
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const secret = (pw: string, salt = random()) =>
  salt + ":" + scryptSync(pw, salt, 64).toString("hex");
const verify = (pw: string, hash: string) =>
  timingSafeEqual(
    Buffer.from(hash),
    Buffer.from(secret(pw, hash.split(":")[0])),
  );
const account = z.object({
  name: z.string().trim().min(1).max(32),
  password: z.string().min(10).max(128),
});
const attempts: number[] = [];
const json = (data: unknown, status = 200) =>
  NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
async function handle(
  req: NextRequest,
  ctx: { params: Promise<{ route: string[] }> },
) {
  try {
    const [op, id] = (await ctx.params).route;
    const post = req.method === "POST",
      host = req.headers.get("host") || "";
    const origin = process.env.HUB_ORIGIN;
    if (origin) {
      if (
        !/^https:\/\/[a-z0-9.-]+$/.test(origin) ||
        origin !== "https://" + host ||
        req.headers.get("x-forwarded-proto") !== "https"
      )
        throw new Problem("需要通过已配置的 HTTPS 域名访问", 403);
    } else if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) {
      throw new Problem("仅允许本机访问", 403);
    }
    if (
      post &&
      (req.headers.get("origin") !== (origin || "http://" + host) ||
        req.headers.get("x-hub") !== "1")
    )
      throw new Problem("来源校验失败", 403);
    const sql = db();
    const user = sql.prepare("SELECT name,pass,prefs FROM owner").get() as
      { name: string; pass: string; prefs: string } | undefined;
    const token = digest(req.cookies.get("hub")?.value || "");
    const signed =
      user &&
      sql
        .prepare("SELECT 1 FROM sessions WHERE hash=? AND expires>?")
        .get(token, Date.now());
    if (!post && op === "state") {
      if (!signed)
        return json({
          setup: !user,
          ...(!user && origin ? { invite: true } : {}),
        });
      const dir = join(root, "backups");
      const backups = existsSync(dir)
        ? readdirSync(dir)
            .filter((x) => existsSync(join(dir, x, "complete.txt")))
            .sort()
            .reverse()
        : [];
      return json({
        user: user.name,
        prefs: JSON.parse(user.prefs),
        items: list(),
        examples: exampleIds(),
        colors: palette(list()),
        backups,
      });
    }
    if (
      Number(req.headers.get("content-length")) > (op === "upload" ? 16e6 : 2e6)
    )
      throw new Problem("内容过大", 413);
    if (post && ["setup", "login", "password"].includes(op)) {
      while (attempts.length && attempts[0] < Date.now() - 60000)
        attempts.shift();
      if (attempts.length >= 10) throw new Problem("尝试过多，请稍后重试", 429);
      const raw = await req.json(),
        { name, password } = account.parse(raw);
      attempts.push(Date.now());
      if (op === "setup") {
        if (user) throw new Problem("已完成初始化", 409);
        if (origin) {
          const code = process.env.HUB_SETUP_CODE;
          if (
            !code ||
            code.length < 24 ||
            typeof raw.invite !== "string" ||
            !timingSafeEqual(
              Buffer.from(digest(raw.invite.trim())),
              Buffer.from(digest(code)),
            )
          ) {
            throw new Problem("请填写服务器生成的初始化码", 403);
          }
        }
        sql
          .prepare("INSERT INTO owner(id,name,pass) VALUES (1,?,?)")
          .run(name, secret(password));
      } else if (op === "login") {
        if (!user || name !== user.name || !verify(password, user.pass))
          throw new Problem("账号或密码有误", 401);
      } else {
        if (
          !signed ||
          !user ||
          !verify(z.string().max(128).parse(raw.old), user.pass)
        )
          throw new Problem("原密码有误", 403);
        sql.prepare("UPDATE owner SET pass=?").run(secret(password));
        sql.exec("DELETE FROM sessions");
      }
      attempts.length = 0;
      const key = random(),
        ttl = 3600 * 24 * 7;
      sql
        .prepare("DELETE FROM sessions WHERE expires<=? OR hash=?")
        .run(Date.now(), token);
      sql
        .prepare("INSERT INTO sessions VALUES(?,?)")
        .run(digest(key), Date.now() + ttl * 1000);
      const res = json({ ok: true });
      res.cookies.set("hub", key, {
        path: "/",
        secure: !!origin,
        httpOnly: true,
        sameSite: "strict",
        maxAge: ttl,
      });
      return res;
    }
    if (!user || !signed) throw new Problem("请重新登录", 401);
    if (op === "providers")
      return json(post ? configure(await req.json()) : publicConfigs());
    if (post && op === "examples") {
      const input = z
        .object({ remove: z.boolean(), today: z.iso.date() })
        .parse(await req.json());
      return json(examples(input.remove, input.today));
    }
    const ollama = async (path: string, payload?: unknown) => {
      const base = new URL(process.env.OLLAMA_URL || "http://127.0.0.1:11434");
      if (
        !["localhost", "127.0.0.1"].includes(base.hostname) ||
        base.protocol !== "http:"
      )
        throw new Problem("请使用本地 Ollama");
      const r = await fetch(new URL(path, base), {
        method: payload ? "POST" : "GET",
        headers: { "Content-Type": "application/json" },
        body: payload ? JSON.stringify(payload) : undefined,
        cache: "no-store",
        signal: AbortSignal.any([
          req.signal,
          AbortSignal.timeout(payload ? 180000 : 4000),
        ]),
        redirect: "error",
      }).catch(() => null);
      if (!r?.ok)
        throw new Problem(
          "无法连接本机模型，请启动 Ollama 并检查模型列表",
          503,
        );
      return r;
    };
    if (!post) {
      if (op === "search")
        return json(
          search(
            (req.nextUrl.searchParams.get("q") || "").trim().slice(0, 200),
          ),
        );
      if (op === "models")
        return json(
          (await (await ollama("/api/tags")).json()).models.map(
            (m: { name: string }) => m.name,
          ),
        );
      if (op === "draft")
        return json(
          JSON.parse(
            String(
              sql.prepare("SELECT body FROM drafts WHERE key=?").get(id)
                ?.body || "null",
            ),
          ),
        );
      if (op === "history")
        return json(
          sql
            .prepare(
              "SELECT content FROM history WHERE item=? ORDER BY id DESC",
            )
            .all(id)
            .map((r) => JSON.parse(String(r.content))),
        );
      if (op === "photo") {
        const item = one(z.uuid().parse(id));
        if (item.kind !== "image" || item.deleted)
          throw new Problem("图片不可用", 404);
        const thumb = req.nextUrl.searchParams.has("thumb");
        const data = readFileSync(
          join(root, "images", id + (thumb ? ".webp" : "")),
        );
        return new Response(new Uint8Array(data), {
          headers: {
            "Content-Type": thumb ? "image/webp" : item.extra.mime,
            "Cache-Control": "private, no-store",
            "Content-Disposition": req.nextUrl.searchParams.has("download")
              ? 'attachment; filename="' +
                id +
                "." +
                item.extra.mime.split("/")[1] +
                '"'
              : "inline",
          },
        });
      }
      throw new Problem("未找到接口", 404);
    }
    if (op === "logout") {
      sql.prepare("DELETE FROM sessions WHERE hash=?").run(token);
      const r = json({ ok: true });
      r.cookies.set("hub", "", {
        secure: !!origin,
        httpOnly: true,
        path: "/",
        sameSite: "strict",
        maxAge: 0,
      });
      return r;
    }
    if (op === "backup") return json({ stamp: snapshot(root) });
    if (op === "upload") {
      const f = (await req.formData()).get("photo");
      if (!(f instanceof File) || f.size > 15e6)
        throw new Problem("单张图片上限 15 MB");
      const buf = Buffer.from(await f.arrayBuffer()),
        img = sharp(buf, { limitInputPixels: 48000000 });
      const meta = await img.metadata().catch(() => null);
      if (!meta || !["png", "jpeg", "webp"].includes(meta.format))
        throw new Problem("请上传 JPG、PNG 或 WebP 图片，最大 4800 万像素");
      const small = await img
        .rotate()
        .resize({
          width: 720,
          height: 720,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp()
        .toBuffer();
      return json(
        transaction(() => {
          const v = write(
            {
              ...blank("image"),
              title: f.name.trim().slice(0, 150) || "图片",
              extra: { mime: "image/" + meta.format, bytes: String(f.size) },
            },
            true,
          );
          const path = join(root, "images", v.id);
          writeFileSync(path, buf);
          writeFileSync(path + ".webp", small);
          return v;
        }),
      );
    }
    const body = await req.json();
    if (op === "chat") {
      const model = z.string().min(1).max(160).parse(body.model);

      const chat = messages.parse(body.messages);
      const prompt = z.string().max(6000).parse(body.prompt);
      if (body.provider && body.provider !== "ollama")
        return cloudChat(
          body.provider,
          model,
          prompt,
          chat,
          body.url,
          req.signal,
        );
      if (/cloud/i.test(model)) throw new Problem("请选择本地模型");
      const r = await ollama("/api/chat", {
        model,
        stream: true,
        messages: [{ role: "system", content: prompt }, ...chat.slice(-20)],
      });
      return new Response(r.body, {
        headers: {
          "Content-Type": "application/x-ndjson",
          "Cache-Control": "no-store",
        },
      });
    }
    if (op === "draft") {
      const key = z.string().max(80).parse(id);
      if (body.clear) sql.prepare("DELETE FROM drafts WHERE key=?").run(key);
      else
        sql
          .prepare("INSERT OR REPLACE INTO drafts VALUES(?,?)")
          .run(key, JSON.stringify(body));
      return json({ ok: true });
    }
    if (op === "prefs") {
      sql
        .prepare("UPDATE owner SET prefs=?")
        .run(JSON.stringify(preferences.parse(body)));
      return json({ ok: true });
    }
    if (op === "save")
      return json(
        transaction(() => {
          if (body.kind === "image") body.extra = one(body.id).extra;
          const saved = write(body);
          sql
            .prepare("DELETE FROM drafts WHERE key=?")
            .run(body.id || body.kind);
          return saved;
        }),
      );
    if (["trash", "restore", "purge"].includes(op)) {
      const v = one(z.uuid().parse(body.id));
      if (v.updated !== body.updated) throw new Problem("请刷新后重试", 409);
      if (op === "purge") {
        if (!v.deleted) throw new Problem("请先移入回收站");
        if (
          list().some(
            (x) =>
              x.project === v.id ||
              x.photos.includes(v.id) ||
              x.body.includes("/api/photo/" + v.id),
          )
        )
          throw new Problem("仍有记录引用此项，请先解除关联");
        transaction(() => {
          sql.prepare("DELETE FROM lookup WHERE id=?").run(v.id);
          sql.prepare("DELETE FROM records WHERE id=?").run(v.id);
        });
        if (v.kind === "image")
          for (const suffix of ["", ".webp"])
            rmSync(join(root, "images", v.id + suffix), { force: true });
      } else
        sql
          .prepare("UPDATE records SET deleted=?,updated=? WHERE id=?")
          .run(op === "trash" ? Date.now() : 0, Date.now(), v.id);
      return json({ ok: true });
    }
    throw new Problem("未找到接口", 404);
  } catch (e) {
    if (e instanceof Problem) return json({ error: e.message }, e.status);
    if (e instanceof z.ZodError || e instanceof SyntaxError)
      return json({ error: "请检查字段格式、长度及网址协议" }, 400);
    console.error(e instanceof Error ? e.message : "request failed");
    return json({ error: "操作失败，请查看终端日志" }, 500);
  }
}
export { handle as GET, handle as POST };
