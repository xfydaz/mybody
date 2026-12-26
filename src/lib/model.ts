export const names = {
  task: "待办事项",
  event: "日历",
  project: "我的项目",
  bookmark: "网址收藏",
  note: "灵感笔记",
  diary: "个人日记",
  image: "图片相册",
  custom: "自定义栏目",
  chat: "AI 助手",
};
export type Kind = keyof typeof names;
export type View = Kind | "home" | "search" | "settings" | "trash";
export const singular: Record<Kind, string> = {
  task: "待办",
  event: "日程",
  project: "项目",
  bookmark: "网址",
  note: "笔记",
  diary: "日记",
  image: "图片",
  custom: "记录",
  chat: "对话",
};
export type Msg = { role: "user" | "assistant"; content: string };
export type Entry = {
  id: string;
  kind: Kind;
  title: string;
  body: string;
  date: string;
  time: string;
  tags: string;
  url: string;
  project: string;
  group: string;
  done: boolean;
  progress: number;
  pin: boolean;
  priority: string;
  mood: string;
  weather: string;
  repeat: string;
  photos: string[];
  extra: Record<string, string>;
  messages: Msg[];
  updated: number;
  deleted: number;
};
export type Layout = { order: Kind[]; hide: Kind[]; wide: Kind[] };
export type Preferences = {
  site?: string;
  provider?: import("./providers").Source;
  tagStyle?: "soft" | "outline" | "flag" | "dot";
  motion?: boolean;

  layouts?: Record<string, Layout>;
  fields?: Record<string, string[]>;
  prompt?: string;
  model?: string;
};
export type State = {
  user?: string;
  setup?: boolean;
  invite?: boolean;
  items?: Entry[];
  examples?: string[];
  colors?: Record<string, number>;
  prefs?: Preferences;
};
export function iso(d = new Date()) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export function blank(kind: Kind, date = iso()): Entry {
  return {
    kind,
    id: "",
    title: "",
    body: "",
    group: "",
    date: ["task", "event", "diary"].includes(kind) ? date : "",
    time: "",
    tags: "",
    project: "",
    url: "",
    pin: false,
    done: false,
    progress: 0,
    mood: "",
    weather: "",
    priority: "普通",
    repeat: "",
    photos: [],
    extra: {},
    messages: [],
    updated: 0,
    deleted: 0,
  };
}
export function nextDate(day: string, repeat: string) {
  const d = new Date(day + "T12:00:00");
  if (repeat === "每月") {
    const n = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + 1);
    d.setDate(
      Math.min(n, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()),
    );
  } else d.setDate(d.getDate() + (repeat === "每周" ? 7 : 1));
  return iso(d);
}
