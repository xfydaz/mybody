"use client";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  Download,
  Ellipsis,
  LogOut,
  Menu,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Star,
  Trash2,
  X,
  House,
  CalendarDays,
  GripVertical,
} from "lucide-react";
import {
  api,
  photo,
  download,
  excerpt,
  icons,
  labels,
  occurrence,
} from "@/lib/client";
import {
  names,
  singular,
  iso,
  blank,
  type Preferences,
  type State,
  type Entry,
  type Kind,
  type View,
} from "@/lib/model";
import { Widgets, defaults } from "@/components/Widgets";
import { Calendar } from "@/components/Calendar";
import Login from "@/components/Login";
import { Palette, Category, Tags, styles } from "@/components/Tags";
import { Shelf, Shortcut, ProjectMini } from "@/components/Shelf";
import { Clock } from "@/components/Clock";
import { BookDashed } from "lucide-react";
import Assistant from "@/components/Assistant";
import Editor from "@/components/Editor";
const sections: [string, View[]][] = [
  ["日常", ["home", "task", "event"]],
  ["收藏与创作", ["bookmark", "project", "note", "diary", "image"]],
  ["工具", ["chat", "custom", "trash", "settings"]],
];
const mobile: View[] = ["home", "task", "note", "event"];
const groups = (rows: Entry[]) =>
  Array.from(new Set(rows.map((x) => x.group).filter(Boolean)));
const dateLabel = (d: Date) =>
  d.toLocaleDateString("zh-CN", {
    month: "long",
    day: "numeric",
    weekday: "long",
  });
function Action({ title, click }: { title: string; click: () => void }) {
  return (
    <button className="chip" onClick={click}>
      <Plus />
      {title}
    </button>
  );
}
export default function Page() {
  const [data, set] = useState<(State & { backups?: string[] }) | null>(null);
  const [view, select] = useState<View>("home"),
    [edit, change] = useState<Entry | null>(null),
    [chat, talk] = useState<Entry>();
  const [dismiss, hideExamples] = useState(false);
  const [day, pick] = useState(iso()),
    [today, date] = useState(iso()),
    [menu, drawer] = useState(false),
    [adding, create] = useState(false),
    [editing, customize] = useState(false);
  const [device, size] = useState("desktop"),
    [layout, arrange] = useState(defaults);
  const [group, filter] = useState(""),
    [query, type] = useState(""),
    [kind, scope] = useState(""),
    [found, match] = useState<string[]>([]),
    [status, choose] = useState("全部");
  const [notice, notify] = useState(""),
    [busy, loading] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const upload = useRef<HTMLInputElement>(null),
    input = useRef<HTMLInputElement>(null);
  const prefs = data?.prefs || {},
    items = data?.items || [],
    all = items
      .filter((x) => !x.deleted)
      .sort((a, b) => Number(b.pin) - Number(a.pin)),
    of = (k: Kind) => all.filter((x) => x.kind === k);
  const nav = (p: View) => {
    select(p);
    drawer(false);
    create(false);
    customize(false);
    filter("");
    choose("全部");
    type("");
    scope("");
    talk(undefined);
    window.scrollTo(0, 0);
  };
  const flash = (s: string) => {
    clearTimeout(timer.current);
    notify(s);
    timer.current = setTimeout(() => notify(""), 3600);
  };
  const run = async (f: () => Promise<void>) => {
    try {
      await f();
    } catch (e) {
      flash((e as Error).message);
    }
  };
  const refresh = async () => set(await api("state"));
  const update = async (p: Preferences) => {
    await api("prefs", { ...prefs, ...p });
    await refresh();
    flash("设置已保存");
  };
  const save = async (v: Entry) => {
    if (
      v.kind === "bookmark" &&
      of("bookmark").some((a) => a.url === v.url && a.id !== v.id) &&
      !confirm("已收藏该网址，确定重复添加？")
    )
      throw Error("未添加");
    await api("save", v);
    await refresh();
    flash("已保存");
  };
  const trash = async (v: Entry) => {
    await api("trash", v);
    await refresh();
    flash("已移入回收站");
  };
  const open = (v: Entry) => {
    create(false);
    if (v.kind === "chat") {
      nav("chat");
      talk(v);
    } else change(v);
  };
  const add = (k: Kind) => {
    create(false);
    if (k === "image") {
      upload.current?.click();
      return;
    }
    if (k === "custom" && !Object.keys(prefs.fields || {}).length) {
      nav("custom");
      flash("请先创建一个栏目");
      return;
    }
    open({
      ...blank(k, view === "event" || k === "event" ? day : today),
      group: view === k ? group : "",
    });
  };
  useEffect(() => {
    run(refresh);
    const resize = () =>
      size(
        window.innerWidth < 700
          ? "mobile"
          : window.innerWidth <= 1180
            ? "tablet"
            : "desktop",
      );
    resize();
    const expire = () => {
      set({ setup: false });
      change(null);
      nav("home");
    };
    window.addEventListener("expired", expire);
    window.addEventListener("resize", resize);
    const interval = setInterval(() => date(iso()), 30000);
    return () => {
      clearInterval(interval);
      window.removeEventListener("expired", expire);
      window.removeEventListener("resize", resize);
    };
  }, []);
  useEffect(() => {
    const hot = (e: KeyboardEvent) => {
      if (edit) return;
      if (e.key === "Escape") {
        drawer(false);
        create(false);
      }
      if (
        data?.user &&
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k"
      ) {
        e.preventDefault();
        nav("search");
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", hot);
    return () => window.removeEventListener("keydown", hot);
  }, [data?.user, edit]);
  useEffect(() => {
    if (!query.trim()) {
      match([]);
      return;
    }
    let current = true;
    const t = setTimeout(
      () =>
        run(async () => {
          const result = await api("search?q=" + encodeURIComponent(query));
          if (current) match(result);
        }),
      180,
    );
    return () => {
      current = false;
      clearTimeout(t);
    };
  }, [query, items.length, items[0]?.updated]);
  useEffect(() => {
    if (edit || menu || adding) document.body.style.overflow = "hidden";
    else document.body.style.overflow = "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [edit, menu, adding]);
  if (!data)
    return (
      <div className="login">
        {notice || "正在打开我的小屋…"}
        {notice && (
          <button className="chip" onClick={() => run(refresh)}>
            重新连接
          </button>
        )}
      </div>
    );
  if (!data.user) return <Login setup={!!data.setup} refresh={refresh} />;
  const user = data.user,
    site = prefs.site || "我的小屋";
  const logout = () =>
    run(async () => {
      await api("logout", {});
      location.reload();
    });
  const hasExamples = !!data.examples?.length;
  const sampleButton = (
    <button
      className="chip sample-btn"
      disabled={busy}
      onClick={() =>
        run(async () => {
          if (
            hasExamples &&
            !confirm("清除未修改的示例？编辑过的示例和你的个人记录会保留。")
          )
            return;
          loading(true);
          try {
            const res = await api("examples", {
              today: iso(),
              remove: hasExamples,
            });
            await refresh();
            filter("");
            hideExamples(hasExamples);
            flash(
              hasExamples
                ? "已清除未修改的示例"
                : "已载入 " + res.added + " 条示例",
            );
          } finally {
            loading(false);
          }
        })
      }
    >
      <BookDashed />
      {hasExamples ? "清除示例" : "载入示例"}
    </button>
  );
  const assistantProps = { all, prefs, update, refresh, trash, run };
  const tasks = of("task")
    .filter((x) => x.date === today || (!x.done && (!x.date || x.date < today)))
    .sort((a, b) => Number(a.done) - Number(b.done));
  const finished = tasks.filter((x) => x.done).length;
  const mainLayout =
    prefs.layouts?.[device] ||
    (device === "tablet"
      ? { ...defaults, wide: ["note"] as Kind[] }
      : defaults);
  const now = new Date(),
    greeting =
      now.getHours() < 6
        ? "夜深了"
        : now.getHours() < 12
          ? "早上好"
          : now.getHours() < 18
            ? "下午好"
            : "晚上好";
  const navItem = (p: View) => {
    const Icon = icons[p];
    return (
      <button
        className={view === p ? "active" : ""}
        key={p}
        onClick={() => nav(p)}
      >
        <Icon />
        {labels[p]}
        {p === "task" && tasks.length > finished ? (
          <small>{tasks.length - finished}</small>
        ) : null}
      </button>
    );
  };
  function empty(k: Kind, desc?: string) {
    const Icon = icons[k];
    return (
      <div className="empty">
        <Icon />
        <span>{desc || "暂无" + singular[k]}</span>
        <button onClick={() => add(k)}>
          {k === "image" ? "上传图片" : "添加" + singular[k]}
          <ArrowRight />
        </button>
      </div>
    );
  }
  function row(v: Entry, compact = false) {
    const Icon = icons[v.kind],
      task = v.kind === "task";
    return (
      <div
        key={v.id}
        className={
          "entry " +
          (task && v.done ? "done " : "") +
          (v.kind === "image" ? "picture" : "")
        }
      >
        {task ? (
          <button
            className={"check " + (v.done ? "checked" : "")}
            aria-label={v.done ? "取消完成" : "完成任务"}
            onClick={() => run(() => save({ ...v, done: !v.done }))}
          >
            {v.done && <Check />}
          </button>
        ) : v.kind === "image" ? (
          <button className="pic" onClick={() => open(v)}>
            <img src={photo(v.id, true)} alt={v.title} />
          </button>
        ) : (
          <div className="iconbox">
            <Icon />
          </div>
        )}
        <button className="entrytext" onClick={() => open(v)}>
          <strong>
            {v.pin && <Star size={13} fill="currentColor" />}
            {v.title}
          </strong>
          {(!compact || !task) && (
            <small>
              {[
                v.kind === "project"
                  ? v.progress + "%"
                  : v.kind === "bookmark"
                    ? new URL(v.url).hostname
                    : v.kind === "image"
                      ? null
                      : v.kind === "diary"
                        ? [v.date, v.mood].join(" ")
                        : v.kind === "event"
                          ? v.time
                          : excerpt(v) || names[v.kind],
              ]
                .filter(Boolean)
                .join(" · ")}
            </small>
          )}
          {(!compact || !task) && (v.group || v.tags) && (
            <span className="row-tags">
              {v.group && <Category name={v.group} />}
              <Tags
                value={v.tags}
                style={prefs.tagStyle}
                limit={compact ? 2 : 5}
              />
            </span>
          )}
          {v.kind === "project" && <progress value={v.progress} max={100} />}
        </button>
        {task && v.priority !== "普通" && (
          <small className="tag">{v.priority}</small>
        )}
        {task && (
          <small
            className={v.date && v.date < today && !v.done ? "danger" : ""}
          >
            {v.date === today ? v.time || "今天" : v.date?.slice(5)}
          </small>
        )}
        {v.url && (
          <a
            className="round"
            href={v.url}
            target="_blank"
            rel="noreferrer"
            aria-label="打开网址"
          >
            <ArrowUpRight />
          </a>
        )}
        {!task && !v.url && v.kind !== "image" && (
          <button
            className="square"
            aria-label="查看详情"
            onClick={() => open(v)}
          >
            <ChevronRight />
          </button>
        )}
      </div>
    );
  }
  function widget(k: Kind) {
    const rows = of(k);
    if (k === "event")
      return (
        <Calendar
          day={day}
          items={all}
          pick={(s, clicked) => {
            pick(s);
            if (clicked) nav("event");
          }}
        />
      );
    if (k === "task")
      return (
        <>
          <div className="taskcount">
            <span>
              已完成 {finished} / {tasks.length}
            </span>
            <progress value={finished} max={tasks.length || 1} />
          </div>
          <div className="grow">
            {tasks.length ? (
              tasks.slice(0, 4).map((v) => row(v, true))
            ) : (
              <div className="quiet">今天还没有安排</div>
            )}
          </div>
          <form
            className="quick"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget,
                title = String(new FormData(form).get("title")).trim();
              if (title)
                run(async () => {
                  await save({ ...blank("task"), title });
                  form.reset();
                });
            }}
          >
            <Plus />
            <input name="title" maxLength={180} placeholder="添加今天的待办…" />
            <button aria-label="添加今天的待办">
              <ArrowRight />
            </button>
          </form>
        </>
      );
    if (k === "bookmark")
      return rows.length ? (
        <div className="shortcuts">
          {rows.slice(0, 8).map((v) => (
            <Shortcut v={v} key={v.id} />
          ))}
        </div>
      ) : (
        empty(k, "收藏常去的网站")
      );
    if (k === "project" && rows.length)
      return (
        <div>
          {rows.slice(0, 3).map((v) => (
            <ProjectMini key={v.id} v={v} open={open} />
          ))}
        </div>
      );
    if (k === "image" && rows.length)
      return (
        <div className="mosaic">
          {rows.slice(0, 4).map((v) => (
            <button key={v.id} onClick={() => open(v)}>
              <img src={photo(v.id, true)} alt={v.title} />
            </button>
          ))}
        </div>
      );
    const lines =
      k === "note"
        ? all
            .filter((v) =>
              ["note", "diary", "project", "bookmark"].includes(v.kind),
            )
            .sort((a, b) => b.updated - a.updated)
        : rows;
    return lines.length ? (
      <div>{lines.slice(0, 3).map((v) => row(v, true))}</div>
    ) : (
      empty(k, k === "note" ? "还没有最近记录" : undefined)
    );
  }
  function collection() {
    const area = view as Kind;
    let rows =
      view === "trash"
        ? items.filter((v) => v.deleted)
        : view === "search"
          ? all.filter(
              (x) =>
                (!query.trim() || found.includes(x.id)) &&
                (!kind || kind === x.kind),
            )
          : of(area);
    if ((view === "project" || view === "bookmark") && rows.length)
      return (
        <Shelf
          rows={rows}
          all={all}
          open={open}
          group={group}
          filter={filter}
          style={prefs.tagStyle}
          onPin={(v) => run(() => save(v))}
        />
      );
    const choices = Array.from(
      new Set([
        ...groups(rows),
        ...(view === "custom" ? Object.keys(prefs.fields || {}) : []),
      ]),
    );
    if (group) rows = rows.filter((x) => x.group === group);
    if (view === "task")
      rows = rows.filter(
        (x) =>
          status === "全部" ||
          (status === "未完成" && !x.done) ||
          (status === "已完成" && x.done) ||
          (status === "今天" && x.date === today) ||
          (status === "逾期" && !x.done && x.date && x.date < today),
      );
    return (
      <>
        {view === "search" && (
          <div className="searchbox">
            <Search />
            <input
              autoFocus
              ref={input}
              placeholder="搜索标题、正文、标签或网址"
              value={query}
              onChange={(e) => type(e.target.value)}
            />
            <select
              value={kind}
              onChange={(e) => {
                scope(e.target.value);
                filter("");
              }}
            >
              <option value="">全部类型</option>
              {Object.entries(names).map(([key, val]) => (
                <option key={key} value={key}>
                  {val}
                </option>
              ))}
            </select>
          </div>
        )}
        {view === "custom" && (
          <form
            className="panel flex gap-3 flex-wrap mb-4"
            onSubmit={(e) => {
              e.preventDefault();
              const el = e.currentTarget,
                f = new FormData(el),
                name = String(f.get("name")).trim(),
                cols = String(f.get("cols"))
                  .split(/[,，]/)
                  .map((x) => x.trim())
                  .filter(Boolean);
              if (
                !name ||
                !cols.length ||
                Object.hasOwn(prefs.fields || {}, name)
              )
                return flash("请检查栏目名称及字段，名称不可重复");
              run(async () => {
                await update({
                  fields: {
                    ...prefs.fields,
                    [name]: Array.from(new Set(cols)),
                  },
                });
                filter(name);
                el.reset();
              });
            }}
          >
            <input required name="name" placeholder="新栏目名称" />
            <input required name="cols" placeholder="文本字段，用逗号分隔" />
            <button className="primary">
              <Plus />
              创建栏目
            </button>
          </form>
        )}
        {view === "task" && (
          <div className="filters">
            {["全部", "今天", "逾期", "未完成", "已完成"].map((s) => (
              <button
                className={status === s ? "primary" : "chip"}
                key={s}
                onClick={() => choose(s)}
              >
                {s}
              </button>
            ))}
          </div>
        )}
        {!!choices.length && (
          <div className="filters">
            {["", ...choices].map((s) => (
              <button
                className={group === s ? "primary" : "chip"}
                key={s}
                onClick={() => filter(s)}
              >
                {s ? <Category name={s} /> : "全部分类"}
              </button>
            ))}
          </div>
        )}
        <div className={"panel " + (view === "image" ? "gallery" : "")}>
          {rows.length ? (
            rows.map((v) =>
              view === "trash" ? (
                <div key={v.id} className="entry">
                  <strong className="grow truncate">{v.title}</strong>
                  <button
                    onClick={() =>
                      run(async () => {
                        await api("restore", v);
                        await refresh();
                      })
                    }
                  >
                    <RotateCcw />
                    恢复
                  </button>
                  <button
                    className="danger"
                    onClick={() => {
                      if (confirm("永久删除后无法找回，确定继续？"))
                        run(async () => {
                          await api("purge", v);
                          await refresh();
                        });
                    }}
                  >
                    <Trash2 />
                    永久删除
                  </button>
                </div>
              ) : (
                row(v)
              ),
            )
          ) : view === "search" || view === "trash" ? (
            <div className="empty">
              {view === "search" ? "没有符合条件的记录" : "回收站是空的"}
            </div>
          ) : (
            empty(area)
          )}
        </div>
      </>
    );
  }
  const dayRows = all
    .filter((v) => occurrence(v, day))
    .sort((a, b) => a.time.localeCompare(b.time));
  return (
    <Palette.Provider value={data.colors || {}}>
      <div className={"shell " + (prefs.motion === false ? "still" : "")}>
        {menu && (
          <button
            aria-label="关闭菜单"
            className="shade"
            onClick={() => drawer(false)}
          />
        )}
        <aside className={menu ? "visible" : ""}>
          <button className="brand" onClick={() => nav("home")}>
            <img src="/icon.svg" alt="" />
            {site}
          </button>
          <nav>
            {sections.map(([s, links]) => (
              <div key={s}>
                <small>{s}</small>
                {links.map(navItem)}
              </div>
            ))}
          </nav>
          <div className="profile">
            <span>{user.slice(0, 1)}</span>
            <b className="truncate">{user}</b>
            <button title="退出登录" className="square" onClick={logout}>
              <LogOut />
            </button>
          </div>
        </aside>
        <main className="workspace">
          <header>
            <button
              className="square burger"
              aria-label="菜单"
              onClick={() => drawer(true)}
            >
              <Menu />
            </button>
            <b>
              <House />
              <span>{site}</span>
              <ChevronRight />
              <em>{labels[view]}</em>
            </b>
            <div className="grow" />
            <button className="finder" onClick={() => nav("search")}>
              <Search />
              <span>搜索空间</span>
              <kbd>Ctrl K</kbd>
            </button>
            {view === "home" && (
              <button
                title="自定义首页"
                className="round"
                onClick={() => {
                  arrange(mainLayout);
                  customize(!editing);
                }}
              >
                <SlidersHorizontal />
              </button>
            )}
            {view !== "chat" && (
              <button
                className="primary"
                onClick={() =>
                  view in names ? add(view as Kind) : create(true)
                }
              >
                <Plus />
                {view === "image"
                  ? "上传图片"
                  : "新建" + (view in names ? singular[view as Kind] : "记录")}
              </button>
            )}
          </header>
          <div className="page" key={view}>
            {view === "home" ? (
              <>
                <div className="banner">
                  <div>
                    <p>
                      <CalendarDays />
                      {dateLabel(new Date(today + "T12:00:00"))}
                      <Clock />
                    </p>
                    <h1>
                      {greeting}，{user}
                    </h1>
                    <p>
                      {tasks.length - finished
                        ? "今天还有 " +
                          (tasks.length - finished) +
                          " 件待办，按自己的节奏来。"
                        : "今天的时间，留给想做的事。"}
                    </p>
                  </div>
                  <img
                    src={
                      prefs.motion === false
                        ? "/cottage.svg"
                        : "/cottage-live.svg"
                    }
                    alt=""
                  />
                </div>
                <Assistant {...assistantProps} compact expand={open} />
                {(!items.length || hasExamples) && !dismiss && (
                  <div className="sample-bar">
                    <small>
                      {hasExamples
                        ? "正在展示示例，可随时清除。"
                        : "第一次使用？先看看填好内容的效果。"}
                    </small>
                    {sampleButton}
                    <button title="收起提示" onClick={() => hideExamples(true)}>
                      <X />
                    </button>
                  </div>
                )}
                {editing && (
                  <div className="editbar">
                    <GripVertical />
                    拖动卡片排序
                    {layout.hide.map((k) => (
                      <Action
                        title={names[k]}
                        key={k}
                        click={() =>
                          arrange({
                            ...layout,
                            hide: layout.hide.filter((x) => x !== k),
                          })
                        }
                      />
                    ))}
                    <div className="grow" />
                    <button className="chip" onClick={() => arrange(defaults)}>
                      恢复默认
                    </button>
                    <button
                      className="primary"
                      onClick={() =>
                        run(async () => {
                          await update({
                            layouts: { ...prefs.layouts, [device]: layout },
                          });
                          customize(false);
                        })
                      }
                    >
                      保存布局
                    </button>
                  </div>
                )}
                <Widgets
                  edit={editing}
                  layout={editing ? layout : mainLayout}
                  update={arrange}
                  go={nav}
                  more={add}
                  render={widget}
                />
              </>
            ) : (
              <>
                <div className="sectiontitle">
                  <h1>{labels[view]}</h1>
                  {view in names && (
                    <small>{of(view as Kind).length} 条记录</small>
                  )}
                </div>
                {view === "event" ? (
                  <div className="agenda">
                    <section className="panel">
                      <Calendar items={all} day={day} pick={pick} />
                    </section>
                    <section className="panel">
                      <div className="tilehead">
                        <h2>{dateLabel(new Date(day + "T12:00:00"))}</h2>
                        <Action title="待办" click={() => add("task")} />
                      </div>
                      {dayRows.length
                        ? dayRows.map((v) => row(v))
                        : empty("event", "这一天还没有安排")}
                    </section>
                  </div>
                ) : view === "chat" ? (
                  <Assistant
                    all={all}
                    prefs={prefs}
                    update={update}
                    refresh={refresh}
                    initial={chat}
                    trash={trash}
                    run={run}
                  />
                ) : view === "settings" ? (
                  <div className="settings">
                    <div className="panel stack">
                      <h2>标签外观</h2>
                      <div className="tag-options">
                        {(Object.keys(styles) as (keyof typeof styles)[]).map(
                          (t) => (
                            <button
                              className={
                                (prefs.tagStyle || "soft") === t ? "chosen" : ""
                              }
                              key={t}
                              onClick={() => run(() => update({ tagStyle: t }))}
                            >
                              <Tags value="设计 旅行" style={t} />
                              {styles[t]}
                            </button>
                          ),
                        )}
                      </div>
                    </div>
                    <div className="panel stack">
                      <h2>动态效果与示例</h2>
                      <button
                        role="switch"
                        aria-checked={prefs.motion !== false}
                        className="chip"
                        onClick={() =>
                          run(() => update({ motion: prefs.motion === false }))
                        }
                      >
                        动态效果 ·{" "}
                        {prefs.motion === false ? "已关闭" : "已开启"}
                      </button>
                      <small>
                        跟随系统的减少动态效果偏好。示例包括项目、网址、任务、笔记、日记和日程，清除时保留修改过的内容。
                      </small>
                      {sampleButton}
                    </div>
                    <form
                      className="panel stack"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const site = String(
                          new FormData(e.currentTarget).get("site"),
                        );
                        run(() => update({ site }));
                      }}
                    >
                      <h2>空间名称</h2>
                      <input
                        name="site"
                        maxLength={20}
                        defaultValue={site}
                        required
                      />
                      <button className="primary">保存名称</button>
                    </form>
                    <div className="panel stack">
                      <h2>数据与备份</h2>
                      <small>
                        备份含完整数据库和图片，保存在本机数据目录的 backups
                        文件夹。
                      </small>
                      <button
                        className="primary"
                        disabled={busy}
                        onClick={() =>
                          run(async () => {
                            loading(true);
                            try {
                              await api("backup", {});
                              await refresh();
                              flash("本地备份已完成");
                            } finally {
                              loading(false);
                            }
                          })
                        }
                      >
                        {busy ? "备份中…" : "立即备份"}
                      </button>
                      {data.backups?.[0] && (
                        <small>最新备份 · {data.backups[0]}</small>
                      )}
                      <button
                        className="chip"
                        onClick={() =>
                          download(
                            "hub-" + today + ".json",
                            JSON.stringify({ items, prefs }, null, 2),
                          )
                        }
                      >
                        <Download />
                        导出记录 JSON（不含图片文件）
                      </button>
                    </div>
                    <form
                      className="panel stack"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const form = e.currentTarget,
                          fields = Object.fromEntries(new FormData(form));
                        run(async () => {
                          await api("password", { ...fields, name: user });
                          form.reset();
                          flash("密码已更新，其他会话已退出");
                        });
                      }}
                    >
                      <h2>更改密码</h2>
                      <input
                        type="password"
                        autoComplete="current-password"
                        required
                        name="old"
                        placeholder="原密码"
                      />
                      <input
                        type="password"
                        autoComplete="new-password"
                        minLength={10}
                        maxLength={128}
                        required
                        name="password"
                        placeholder="新密码，至少 10 位"
                      />
                      <button className="chip">更新密码</button>
                    </form>
                    <div className="panel stack">
                      <h2>本地账号</h2>
                      <p>{user}</p>
                      <button className="chip" onClick={logout}>
                        <LogOut />
                        退出登录
                      </button>
                    </div>
                  </div>
                ) : (
                  collection()
                )}
              </>
            )}
          </div>
        </main>
        <div className="mobile">
          {mobile.map(navItem)}
          <button onClick={() => drawer(true)}>
            <Ellipsis />
            更多
          </button>
        </div>
        <input
          ref={upload}
          hidden
          type="file"
          multiple
          accept="image/jpeg,image/webp,image/png"
          onChange={(e) => {
            const files = Array.from(e.target.files || []);
            e.target.value = "";
            run(async () => {
              try {
                for (const f of files) {
                  flash("正在上传 " + f.name);
                  const d = new FormData();
                  d.append("photo", f);
                  const v = await api("upload", d);
                  if (group && view === "image")
                    await api("save", { ...v, group });
                }
                flash("已保存 " + files.length + " 张图片");
              } finally {
                await refresh();
              }
            });
          }}
        />
        {adding && (
          <div className="veil" onClick={() => create(false)}>
            <div
              role="dialog"
              className="modal small"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="bar">
                <h2>新建记录</h2>
                <button aria-label="关闭" onClick={() => create(false)}>
                  <X />
                </button>
              </div>
              <div className="addgrid">
                {(Object.keys(names) as Kind[])
                  .filter((k) => k !== "chat")
                  .map((k) => {
                    const Icon = icons[k];
                    return (
                      <button key={k} onClick={() => add(k)}>
                        <Icon />
                        {singular[k]}
                      </button>
                    );
                  })}
              </div>
            </div>
          </div>
        )}
        {edit && (
          <Editor
            key={edit.id || edit.kind}
            init={edit}
            all={all}
            prefs={prefs}
            run={run}
            close={() => change(null)}
            refresh={refresh}
            save={save}
            trash={trash}
            open={open}
          />
        )}
        {notice && (
          <div key={notice} className="toast" role="status">
            {notice}
          </div>
        )}
      </div>
    </Palette.Provider>
  );
}
