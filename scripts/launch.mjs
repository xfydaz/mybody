import { spawn, spawnSync } from "node:child_process";
import {
  existsSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  statSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { createHash } from "node:crypto";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import { once } from "node:events";
process.chdir(fileURLToPath(new URL("..", import.meta.url)));
process.env.NEXT_TELEMETRY_DISABLED = "1";
const win = process.platform === "win32";
const url = "http://127.0.0.1:3210";
function open() {
  if (win)
    spawn("rundll32.exe", ["url.dll,FileProtocolHandler", url], {
      stdio: "ignore",
    }).on("error", () => console.log(url));
}
const gate = createServer();
try {
  gate.listen(3210, "127.0.0.1");
  await once(gate, "listening");
  gate.close();
} catch {
  console.error("3210 端口已被占用。如已启动，请在浏览器访问 " + url);
  process.exit(1);
}
function digest(files) {
  const hash = createHash("sha256").update(
    process.version + process.platform + process.arch,
  );
  function add(key) {
    if (statSync(key).isDirectory())
      for (const file of readdirSync(key).sort()) add(join(key, file));
    else hash.update(key).update(readFileSync(key));
  }
  files.forEach(add);
  return hash.digest("hex");
}
function read(file) {
  return existsSync(file) ? readFileSync(file, "utf8") : "";
}
const install = digest(["package.json", "package-lock.json"]);
const marker = "node_modules/.hub-packages";
if (
  read(marker) !== install ||
  !existsSync("node_modules/next/dist/bin/next")
) {
  console.log("首次运行，正在安装依赖，请保持网络连接…");
  const proc = spawnSync(
    win ? "npm.cmd" : "npm",
    ["ci", "--include=dev", "--no-fund", "--no-audit"],
    { stdio: "inherit", shell: win },
  );
  if (proc.status !== 0) process.exit(1);
  writeFileSync(marker, install);
}
const cli = resolve("node_modules/next/dist/bin/next");
const files = [
  "src",
  "public",
  "next.config.mjs",
  "postcss.config.mjs",
  "tsconfig.json",
  "scripts",
];
const build = () => install + digest(files);
if (!existsSync(".next/BUILD_ID") || read(".next/hub-build") !== build()) {
  console.log("正在构建网站…");
  if (
    spawnSync(process.execPath, [cli, "build", "--webpack"], {
      stdio: "inherit",
    }).status !== 0
  )
    process.exit(1);
  writeFileSync(".next/hub-build", build());
}
const server = spawn(
  process.execPath,
  [cli, "start", "-H", "127.0.0.1", "-p", "3210"],
  { stdio: "inherit" },
);
const exit = once(server, "exit");
for (let i = 0; i < 80 && server.exitCode === null; i++) {
  await new Promise((r) => setTimeout(r, 500));
  try {
    const res = await fetch(url + "/api/state", {
      signal: AbortSignal.timeout(1800),
    });
    const check = await res.json();
    if (res.ok && typeof check.setup === "boolean") {
      console.log("已启动 " + url + " 。请保留此窗口，按 Ctrl+C 停止。");
      open();
      break;
    }
  } catch {}
}
const [code] = await exit;
process.exitCode = code ?? 0;
