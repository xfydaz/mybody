import path from "node:path";
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
if (fs.existsSync(".env.local")) process.loadEnvFile(".env.local");
if (!process.argv[2]) throw Error("请指定备份目录");
const root = path.resolve(
    process.env.HUB_ROOT ||
      (process.platform === "win32" && process.env.LOCALAPPDATA
        ? path.join(process.env.LOCALAPPDATA, "MyBody", "data")
        : "data"),
  ),
  src = path.resolve(process.argv[2]);
if (fs.existsSync(root))
  throw Error("请先停止服务，将现有数据目录改名保存，或指定全新的 HUB_ROOT");
if (!fs.existsSync(path.join(src, "complete.txt"))) throw Error("备份不完整");
const file = path.join(src, "hub.sqlite"),
  sql = new DatabaseSync(file, { readOnly: true });
if (sql.prepare("PRAGMA integrity_check").get().integrity_check !== "ok")
  throw Error("数据库完整性校验失败");
for (const { id } of sql
  .prepare("SELECT id FROM records WHERE kind='image'")
  .all()) {
  if (
    !/^[a-f0-9-]{36}$/.test(id) ||
    !fs.existsSync(path.join(src, "images", id))
  )
    throw Error("图片缺失");
}
sql.close();
fs.mkdirSync(root, { recursive: true });
fs.copyFileSync(
  file,
  path.join(root, "hub.sqlite"),
  fs.constants.COPYFILE_EXCL,
);
fs.cpSync(path.join(src, "images"), path.join(root, "images"), {
  recursive: true,
});
console.log("已恢复到", root);
