import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
export function snapshot(root) {
  const stamp = new Date().toISOString().replaceAll(":", "-");
  const dir = path.join(root, "backups", stamp);
  fs.mkdirSync(dir, { recursive: true });
  const sql = new DatabaseSync(path.join(root, "hub.sqlite"));
  try {
    sql.prepare("VACUUM INTO ?").run(path.join(dir, "hub.sqlite"));
    const clean = new DatabaseSync(path.join(dir, "hub.sqlite"));
    try {
      clean.exec("DELETE FROM sessions; VACUUM");
    } finally {
      clean.close();
    }
    fs.cpSync(path.join(root, "images"), path.join(dir, "images"), {
      recursive: true,
    });
    fs.writeFileSync(path.join(dir, "complete.txt"), stamp);
  } finally {
    sql.close();
  }
  return stamp;
}
