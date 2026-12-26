import { snapshot } from "./snapshot.mjs";
import path from "node:path";
import fs from "node:fs";
if (fs.existsSync(".env.local")) process.loadEnvFile(".env.local");
const root = path.resolve(
  process.env.HUB_ROOT ||
    (process.platform === "win32" && process.env.LOCALAPPDATA
      ? path.join(process.env.LOCALAPPDATA, "MyBody", "data")
      : "data"),
);
if (!fs.existsSync(path.join(root, "hub.sqlite"))) throw Error("请先启动网站");
console.log("备份完成", path.join(root, "backups", snapshot(root)));
