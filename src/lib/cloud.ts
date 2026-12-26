import { readFileSync, existsSync, writeFileSync, renameSync } from "node:fs";
import { join } from "node:path";
import { lookup } from "node:dns/promises";
import { request } from "node:https";
import { BlockList } from "node:net";
import { Readable } from "node:stream";
import { z } from "zod";
import { Problem, root } from "./db";
import { providers, type Cloud, type Configs } from "./providers";
import type { Msg } from "./model";
const path = join(root, "api-keys.local.json");
type Saved = Partial<
  Record<Cloud, { key: string; url: string; model: string }>
>;
const read = (): Saved =>
  existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : {};
const ids = ["deepseek", "openai", "custom"] as const;
const source = z.enum(ids);
const modelName = z.string().trim().min(1).max(160);
function config(k: Cloud) {
  const saved = read()[k],
    p = providers[k];
  const envKey =
    k === "custom" ? "" : process.env[k.toUpperCase() + "_API_KEY"];
  return {
    url: p.url || saved?.url || "",
    model: saved?.model || p.models[0] || "",
    key: envKey || saved?.key || "",
    env: Boolean(envKey),
  };
}
export function publicConfigs() {
  const info = {} as Configs;
  for (const k of ids) {
    const { key, ...v } = config(k);
    info[k] = { ...v, ready: !!key && !!v.model && !!v.url };
  }
  return info;
}
function address(s: string) {
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    throw new Problem("请填写完整的 HTTPS 接口根地址");
  }
  if (
    u.protocol !== "https:" ||
    u.username ||
    u.password ||
    u.port ||
    u.search ||
    u.hash ||
    !u.hostname.includes(".") ||
    u.hostname.endsWith(".local") ||
    u.hostname.endsWith(".localhost")
  )
    throw new Problem("请使用公共 HTTPS 根地址，不带密钥、端口或查询参数");
  return u.href.replace(/\/+$/, "").replace(/\/chat\/completions$/, "");
}
export function configure(body: unknown) {
  const v = z
    .object({
      provider: source,
      key: z.string().trim().max(1024).optional(),
      url: z.string().max(500).optional(),
      model: z.string().optional(),
      remove: z.boolean().optional(),
    })
    .parse(body);
  const k = v.provider,
    saved = read(),
    old = config(k);
  if (v.remove) delete saved[k];
  else {
    const url = address(providers[k].url || v.url || "");
    if (!v.key && old.url !== url)
      throw new Problem("切换接口地址后，请重新输入对应的 API Key");
    const key = old.env ? "" : v.key || old.key;
    if (!old.env && !/^[!-~]+$/.test(key))
      throw new Problem("请输入有效的 API Key");
    saved[k] = { key, url, model: modelName.parse(v.model) };
  }
  const tmp = path + ".tmp";
  writeFileSync(tmp, JSON.stringify(saved), { mode: 0o600 });
  renameSync(tmp, path);
  return publicConfigs();
}
// Resolve once, bind the TLS connection to a public address and never follow redirects.
const reserved = new BlockList();
for (const [ip, n] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 3],
] as const)
  reserved.addSubnet(ip, n);
export async function cloudChat(
  provider: unknown,
  model: string,
  prompt: string,
  chat: Msg[],
  expectedUrl: unknown,
  signal: AbortSignal,
) {
  const k = source.parse(provider),
    cfg = config(k);
  if (!cfg.key || !cfg.url) throw new Problem("请先在模型设置中添加 API Key");
  if (cfg.url !== expectedUrl)
    throw new Problem("接口配置已变化，请重新打开助手确认地址");
  const endpoint = new URL(address(cfg.url) + "/chat/completions");
  const answer = await lookup(endpoint.hostname, { family: 4 }).catch(
    () => null,
  );
  if (!answer || reserved.check(answer.address))
    throw new Problem("无法解析到公开的服务地址，请检查网络和接口地址");
  const payload = JSON.stringify({
    model: modelName.parse(model),
    stream: true,
    messages: [
      ...(prompt ? [{ role: "system", content: prompt }] : []),
      ...chat.slice(-20),
    ],
  });
  const response = await new Promise<import("node:http").IncomingMessage>(
    (resolve, reject) => {
      const req = request(
        endpoint,
        {
          method: "POST",
          agent: false,
          family: 4,
          lookup: (_, __, cb) => cb(null, answer.address, 4),
          signal: AbortSignal.any([signal, AbortSignal.timeout(180000)]),
          headers: {
            Authorization: "Bearer " + cfg.key,
            "Content-Type": "application/json",
            Accept: "text/event-stream",
            "Content-Length": Buffer.byteLength(payload),
          },
        },
        resolve,
      );
      req.on("error", () =>
        reject(new Problem("服务连接失败，请检查网络或接口地址", 503)),
      );
      req.end(payload);
    },
  );
  const code = response.statusCode || 500;
  if (code !== 200) {
    response.resume();
    throw new Problem(
      (
        {
          401: "API Key 无效",
          403: "服务拒绝访问，请检查密钥权限",
          402: "API 余额不足",
          429: "额度不足或请求过于频繁",
          404: "未找到该模型或接口路径",
        } as Record<number, string>
      )[code] || "模型请求失败，请检查模型名称和接口配置",
      502,
    );
  }
  const stream = Readable.toWeb(response) as ReadableStream<Uint8Array>;
  return new Response(stream, {
    headers: {
      "Content-Type": response.headers["content-type"]?.includes(
        "application/json",
      )
        ? "application/json"
        : "text/event-stream",
      "Cache-Control": "no-store",
    },
  });
}
