import { useState, type CSSProperties } from "react";
import {
  Globe2,
  Braces,
  Camera,
  BookOpen,
  Map,
  Palette,
  Leaf,
  Music,
  PenLine,
  ArrowUpRight,
  Star,
  ExternalLink,
  CalendarDays,
  ListChecks,
  LayoutGrid,
  Rows3,
  Search,
  Link2,
  Check,
  LibraryBig,
  Compass,
  CloudSun,
  Layers3,
  FolderOpen,
  Hourglass,
  Mountain,
  ChartNoAxesCombined,
} from "lucide-react";
import type { Entry, Preferences } from "@/lib/model";
import { iso } from "@/lib/model";
import { excerpt } from "@/lib/client";
import { Category, Tags, useTone, hash, splitTags } from "./Tags";
function emblem(v: Entry) {
  const s = v.group + " " + v.title + " " + v.url;
  const types: [RegExp, typeof Globe2][] = [
    [/github|开发|代码|网站|程序|mdn/i, Braces],
    [/摄影|图片|unsplash|照片/i, Camera],
    [/旅行|路线|地图|城市/i, Map],
    [/花|植物|阳台|种植/i, Leaf],
    [/设计|配色|画|界面/i, Palette],
    [/读书|文档|博物馆|文化/i, LibraryBig],
    [/天气/i, CloudSun],
    [/音乐/i, Music],
  ];
  return (
    types.find(([r]) => r.test(s))?.[1] ||
    [
      Globe2,
      BookOpen,
      Compass,
      Layers3,
      FolderOpen,
      Mountain,
      ChartNoAxesCombined,
    ][hash(v.title) % 7]
  );
}
function Mark({ v }: { v: Entry }) {
  const Icon = emblem(v);
  return (
    <span className="mark" style={useTone(v.group)}>
      <Icon />
    </span>
  );
}
export function Shortcut({ v }: { v: Entry }) {
  return (
    <a
      className="shortcut"
      href={v.url}
      target="_blank"
      rel="noreferrer"
      title={(v.group || "未分类") + " · " + v.title}
    >
      <Mark v={v} />
      <small>{v.title}</small>
    </a>
  );
}
function Ring({ n }: { n: number }) {
  return (
    <span className="progress-dial">
      <svg viewBox="0 0 60 60">
        <circle cx="30" cy="30" r="25" />
        <circle
          cx="30"
          cy="30"
          r="25"
          pathLength="100"
          strokeDasharray="100"
          strokeDashoffset={100 - n}
        />
      </svg>
      <b>{n}%</b>
    </span>
  );
}
export function ProjectMini({
  v,
  open,
}: {
  v: Entry;
  open: (v: Entry) => void;
}) {
  return (
    <button
      className="project-mini"
      style={useTone(v.group)}
      onClick={() => open(v)}
    >
      <Mark v={v} />
      <span className="min-w-0 grow text-left">
        <b className="block truncate">{v.title}</b>
        <small>
          {v.progress === 100
            ? "已完成"
            : v.date
              ? "截止 " + v.date.slice(5)
              : v.group || "进行中"}
        </small>
      </span>
      <Ring n={v.progress} />
    </button>
  );
}
function Filter({
  name,
  n,
  on,
  select,
}: {
  name: string;
  n: number;
  on: boolean;
  select: () => void;
}) {
  return (
    <button
      className={"filter-chip " + (on ? "selected" : "")}
      aria-pressed={on}
      style={useTone(name)}
      onClick={select}
    >
      {name ? <Category name={name} /> : <span>全部</span>}
      <small>{n}</small>
    </button>
  );
}
function Sketch({ variant }: { variant: number }) {
  return (
    <svg className="sketch" viewBox="0 0 176 70" fill="none" aria-hidden="true">
      {variant === 0 ? (
        <>
          <circle cx="125" cy="21" r="15" fill="currentColor" opacity=".18" />
          <path d="M2 68 74 12 104 38 128 29 179 69ZM52 30l17-4 13 5 4-8M78 68l33-24 15 6 14-12" />
          <path d="M58 68v-12m-10 1h20L58 35Zm98 11V54m-12 2h23l-12-24Z" />
        </>
      ) : variant === 1 ? (
        <>
          <path d="m72 67-5-25h50l-7 25zm20-26C92 28 84 17 69 7 64 27 74 35 92 41Zm0 0Q84 8 109 2q4 33-17 39Zm1-2q10-26 42-23-5 21-42 23zm-30 5Q37 44 38 22q22 0 25 22zm68 23V40q6-11 16-4v31m5-27h14v27M16 67h156" />
        </>
      ) : (
        <>
          <path d="M20 68h153M40 67V10h92v58M40 24h92M52 16h3m6 0h3m6 0h3M57 36h34v21H57zm42 0h20m-20 8h14m-14 9h18" />
          <rect
            x="122"
            y="36"
            width="30"
            height="32"
            rx="5"
            fill="var(--wash)"
          />
          <path d="M132 60h10" />
        </>
      )}
    </svg>
  );
}
function Tile({
  v,
  all,
  open,
  style,
  index,
  list,
  onPin,
}: {
  v: Entry;
  all: Entry[];
  open: (v: Entry) => void;
  style: Preferences["tagStyle"];
  index: number;
  list: boolean;
  onPin: (v: Entry) => void;
}) {
  const color = useTone(v.group);
  const proj = v.kind === "project",
    tasks = all.filter((x) => x.project === v.id && x.kind === "task"),
    done = tasks.filter((x) => x.done).length;
  const website = v.url ? new URL(v.url).hostname.replace(/^www\./, "") : "";
  const status =
    v.progress === 100
      ? "已完成"
      : v.date && v.date < iso()
        ? "已逾期"
        : v.progress
          ? "进行中"
          : "未开始";
  const related = all.filter((x) => x.project === v.id);
  const links = proj
    ? Object.entries(v.extra).filter(
        ([k, url]) =>
          ["后台地址", "代码仓库"].includes(k) && /^https?:\/\//i.test(url),
      )
    : [];
  return (
    <article
      className={"shelf-card " + (proj ? "work" : "web")}
      style={
        { ...color, "--delay": Math.min(index, 8) * 42 + "ms" } as CSSProperties
      }
    >
      <div className="cover">
        {proj && !list && (
          <Sketch
            variant={
              /阳台|植物|花园/.test(v.title)
                ? 1
                : /旅行|漫游|摄影/.test(v.title)
                  ? 0
                  : /网站|界面|设计/.test(v.title)
                    ? 2
                    : hash(v.title) % 3
            }
          />
        )}
        <Mark v={v} />
        <Category name={v.group} />
        <span className="grow" />
        <button
          className="square"
          aria-label={v.pin ? "取消置顶" : "置顶"}
          onClick={() => onPin({ ...v, pin: !v.pin })}
        >
          <Star fill={v.pin ? "currentColor" : "none"} />
        </button>
        <button
          className="square"
          aria-label={"编辑" + v.title}
          onClick={() => open(v)}
        >
          <PenLine />
        </button>
      </div>
      <div className="card-body">
        <div className="flex gap-3 items-center">
          <button className="card-title" onClick={() => open(v)}>
            {v.title}
          </button>
          {proj ? (
            <Ring n={v.progress} />
          ) : (
            <a
              href={v.url}
              className="round"
              target="_blank"
              rel="noreferrer"
              title="打开网站"
            >
              <ArrowUpRight />
            </a>
          )}
        </div>
        {!proj && (
          <a href={v.url} className="domain" target="_blank" rel="noreferrer">
            <Globe2 />
            {website}
          </a>
        )}
        <p>
          {excerpt(v) ||
            (proj
              ? "添加项目简介，记录下一步计划。"
              : "添加备注，记下收藏理由。")}
        </p>
        <Tags value={v.tags} style={style} />
      </div>
      {proj && (
        <div className="card-base">
          <span className={"state " + (status === "已逾期" ? "late" : "")}>
            {v.progress === 100 ? <Check /> : <Hourglass />}
            {status}
          </span>
          <span title="任务完成情况">
            <ListChecks />
            {tasks.length
              ? done + " / " + tasks.length
              : related.length + " 条关联"}
          </span>
          {v.date && (
            <span>
              <CalendarDays />
              {v.date.slice(5)}
            </span>
          )}
          {(v.url || links.length > 0) && (
            <div className="card-links">
              {v.url && (
                <a href={v.url} target="_blank" rel="noreferrer">
                  <ExternalLink />
                  网站
                </a>
              )}
              {links.map(([k, url]) => (
                <a key={k} href={url} target="_blank" rel="noreferrer">
                  <Link2 />
                  {k}
                </a>
              ))}
            </div>
          )}
        </div>
      )}
    </article>
  );
}
export function Shelf({
  rows,
  all,
  open,
  group,
  filter,
  style,
  onPin,
}: {
  rows: Entry[];
  all: Entry[];
  open: (v: Entry) => void;
  group: string;
  filter: (x: string) => void;
  style: Preferences["tagStyle"];
  onPin: (v: Entry) => void;
}) {
  const [list, mode] = useState(false),
    [q, query] = useState(""),
    [tag, select] = useState("");
  const categories = Array.from(
    new Set(rows.map((v) => v.group).filter(Boolean)),
  ).sort();
  const tags = Array.from(new Set(rows.flatMap((v) => splitTags(v.tags))));
  const groupFilter = categories.includes(group) ? group : "",
    tagFilter = tags.includes(tag) ? tag : "";
  const visible = rows.filter(
    (v) =>
      (!groupFilter || v.group === groupFilter) &&
      (!tagFilter || splitTags(v.tags).includes(tagFilter)) &&
      [v.title, v.tags, v.url, v.body, v.group]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  return (
    <>
      <div className="shelf-tools">
        <span className="shelf-search">
          <Search />
          <input
            aria-label="搜索当前列表"
            placeholder="搜索名称、标签或网址…"
            value={q}
            onChange={(e) => query(e.target.value)}
          />
        </span>
        <select
          aria-label="按标签筛选"
          value={tagFilter}
          onChange={(e) => select(e.target.value)}
        >
          <option value="">全部标签</option>
          {tags.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <div className="modes">
          <button
            title="卡片视图"
            className={list ? "" : "active"}
            onClick={() => mode(false)}
          >
            <LayoutGrid />
          </button>
          <button
            title="列表视图"
            className={list ? "active" : ""}
            onClick={() => mode(true)}
          >
            <Rows3 />
          </button>
        </div>
      </div>
      <div className="group-filters">
        {["", ...categories].map((s) => (
          <Filter
            name={s}
            key={s}
            n={s ? rows.filter((v) => v.group === s).length : rows.length}
            on={s === groupFilter}
            select={() => filter(s)}
          />
        ))}
      </div>
      <div
        className={"shelf " + (list ? "as-list" : "")}
        key={groupFilter + "|" + tagFilter + "|" + list}
      >
        {visible.map((v, index) => (
          <Tile
            key={v.id}
            v={v}
            all={all}
            open={open}
            style={style}
            index={index}
            list={list}
            onPin={onPin}
          />
        ))}
      </div>
      {!visible.length && (
        <div className="panel empty">
          没有符合条件的记录
          <button
            onClick={() => {
              filter("");
              query("");
              select("");
            }}
          >
            清除筛选
          </button>
        </div>
      )}
    </>
  );
}
