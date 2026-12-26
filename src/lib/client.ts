import {
  LayoutDashboard,
  CheckCheck,
  CalendarDays,
  FolderKanban,
  Bookmark,
  NotebookPen,
  BookOpen,
  Images,
  Blocks,
  Sparkles,
  Settings2,
  Trash2,
  Search,
} from "lucide-react";
import { names, type View, type Entry } from "./model";
export const icons = {
  home: LayoutDashboard,
  task: CheckCheck,
  event: CalendarDays,
  project: FolderKanban,
  bookmark: Bookmark,
  note: NotebookPen,
  diary: BookOpen,
  image: Images,
  custom: Blocks,
  chat: Sparkles,
  settings: Settings2,
  trash: Trash2,
  search: Search,
};
export const labels: Record<View, string> = {
  ...names,
  home: "工作空间",
  search: "全局搜索",
  settings: "系统设置",
  trash: "回收站",
};
export function photo(id: string, thumb = false) {
  return "/api/photo/" + id + (thumb ? "?thumb" : "");
}
export async function api(path: string, data?: unknown) {
  const post = data !== undefined;
  const file = data instanceof FormData;
  const r = await fetch("/api/" + path, {
    method: post ? "POST" : "GET",
    headers: post
      ? {
          "x-hub": "1",
          ...(!file ? { "Content-Type": "application/json" } : {}),
        }
      : {},
    body: file ? data : JSON.stringify(data),
    cache: "no-store",
  });
  const v = await r.json();
  if (!r.ok) {
    if (r.status === 401 && path !== "login")
      window.dispatchEvent(new Event("expired"));
    throw Error(v.error || "操作失败");
  }
  return v;
}
export const excerpt = (v: Entry) =>
  v.body
    .replace(/!\[.*?\]\(.*?\)/g, "")
    .replace(/[#*`>~]/g, "")
    .slice(0, 90)
    .trim();
export function download(name: string, data: string) {
  const a = document.createElement("a");
  a.download = name;
  a.href = URL.createObjectURL(
    new Blob([data], { type: "text/plain;charset=utf-8" }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
export function occurrence(item: Entry, day: string) {
  if (!item.date || day < item.date) return false;
  if (day === item.date) return true;
  if (item.kind !== "event") return false;
  if (item.repeat === "每天") return true;
  if (item.repeat === "每周")
    return new Date(day).getUTCDay() === new Date(item.date).getUTCDay();
  return item.repeat === "每月" && item.date.slice(-2) === day.slice(-2);
}
