"use client";
import { Tags, Category } from "./Tags";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  X,
  Trash2,
  Star,
  Download,
  History,
  ImagePlus,
  ArrowUpRight,
} from "lucide-react";
import { singular, type Entry, type Preferences } from "@/lib/model";
import { api, photo, download } from "@/lib/client";
const Rich = dynamic(() => import("./Rich"), {
  ssr: false,
  loading: () => <div>正在打开编辑器…</div>,
});
export default function Editor({
  init,
  all,
  prefs,
  close,
  run,
  refresh,
  save,
  trash,
  open,
}: {
  init: Entry;
  all: Entry[];
  prefs: Preferences;
  close: () => void;
  run: (f: () => Promise<void>) => void;
  refresh: () => Promise<void>;
  save: (v: Entry) => Promise<void>;
  trash: (v: Entry) => Promise<void>;
  open: (v: Entry) => void;
}) {
  const [v, set] = useState(init),
    [raw, toggle] = useState(false),
    [versions, history] = useState<Entry[]>([]),
    [rev, tick] = useState(0),
    [busy, wait] = useState(false),
    [draft, hint] = useState("");
  const k = v.kind,
    rich = ["note", "diary", "project"].includes(k),
    key = init.id || k;
  const patch = (p: Partial<Entry>) => set((old) => ({ ...old, ...p }));
  const queue = useRef(Promise.resolve());
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const imageInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!rich) return;
    let alive = true;
    api("draft/" + key)
      .then((x) => {
        if (
          alive &&
          x &&
          x.updated === init.updated &&
          confirm("有未提交的草稿，继续编辑吗？")
        ) {
          set(x);
          tick((n) => n + 1);
        }
      })
      .catch(() => hint("读取草稿失败"));
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    if (!rich || v === init || busy) return;
    const block = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", block);
    hint("编辑中");
    timer.current = setTimeout(() => {
      queue.current = queue.current
        .then(() => api("draft/" + key, v))
        .then(() => hint("草稿已保存"))
        .catch(() => hint("草稿保存失败"));
    }, 700);
    return () => {
      clearTimeout(timer.current);
      window.removeEventListener("beforeunload", block);
    };
  }, [v, busy]);
  const quit = () =>
    run(async () => {
      if (v !== init && !confirm("放弃本次编辑和草稿？")) return;
      clearTimeout(timer.current);
      await queue.current;
      if (rich) await api("draft/" + key, { clear: true });
      close();
    });
  const submit = (remove = false) =>
    run(async () => {
      if (busy) return;
      wait(true);
      clearTimeout(timer.current);
      try {
        await queue.current;
        if (remove) {
          await trash(init);
          if (rich) await api("draft/" + key, { clear: true });
        } else await save(v);
        close();
      } finally {
        wait(false);
      }
    });
  const related = all.filter((x) => x.project === v.id && v.id);
  const groups = Array.from(
    new Set(all.filter((a) => a.kind === k && a.group).map((x) => x.group)),
  );
  return (
    <div className="veil">
      <form
        role="dialog"
        aria-modal="true"
        className="modal"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="bar">
          <h2>
            {v.id ? "编辑" : "新建"}
            {singular[k]}
          </h2>
          <span className="grow" />
          <small>{draft}</small>
          <button
            type="button"
            title="置顶"
            className="square"
            onClick={() => patch({ pin: !v.pin })}
          >
            <Star fill={v.pin ? "currentColor" : "none"} />
          </button>
          <button
            className="square"
            type="button"
            aria-label="关闭"
            onClick={quit}
          >
            <X />
          </button>
        </div>
        <div className="formbody">
          <input
            className="titleinput"
            required
            autoFocus
            placeholder="添加标题"
            aria-label="标题"
            maxLength={180}
            value={v.title}
            onChange={(e) => patch({ title: e.target.value })}
          />
          {k === "image" && (
            <>
              <img className="full" src={photo(v.id)} alt={v.title} />
              <a href={photo(v.id) + "?download"} download>
                下载原图 · {(Number(v.extra.bytes) / 1024 / 1024).toFixed(2)} MB
              </a>
            </>
          )}
          {(k === "bookmark" || k === "project") && (
            <label>
              网址
              <input
                type="url"
                required={k === "bookmark"}
                placeholder="https://"
                value={v.url}
                onChange={(e) => patch({ url: e.target.value })}
              />
            </label>
          )}
          <div className="pair">
            {["task", "diary", "event", "project"].includes(k) && (
              <label>
                {k === "project" ? "截止日期" : "日期"}
                <input
                  type="date"
                  required={k === "event" || k === "diary"}
                  value={v.date}
                  onChange={(e) => patch({ date: e.target.value })}
                />
              </label>
            )}
            {["task", "event"].includes(k) && (
              <>
                <label>
                  时间
                  <input
                    type="time"
                    value={v.time}
                    onChange={(e) => patch({ time: e.target.value })}
                  />
                </label>
                <label>
                  重复
                  <select
                    value={v.repeat}
                    onChange={(e) => patch({ repeat: e.target.value })}
                  >
                    <option value="">不重复</option>
                    {["每天", "每周", "每月"].map((a) => (
                      <option key={a}>{a}</option>
                    ))}
                  </select>
                </label>
              </>
            )}
            {k === "task" && (
              <label>
                优先级
                <select
                  value={v.priority}
                  onChange={(e) => patch({ priority: e.target.value })}
                >
                  <option>普通</option>
                  <option>重要</option>
                  <option>紧急</option>
                </select>
              </label>
            )}
            {k === "diary" && (
              <>
                <label>
                  心情
                  <input
                    value={v.mood}
                    placeholder="今天感觉怎样"
                    onChange={(e) => patch({ mood: e.target.value })}
                  />
                </label>
                <label>
                  天气
                  <input
                    value={v.weather}
                    onChange={(e) => patch({ weather: e.target.value })}
                  />
                </label>
              </>
            )}
            {k === "project" && (
              <>
                <label>
                  进度 · {v.progress}%
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={v.progress}
                    onChange={(e) => patch({ progress: +e.target.value })}
                  />
                </label>
                {["后台地址", "代码仓库"].map((a) => (
                  <label key={a}>
                    {a}
                    <input
                      type="url"
                      value={v.extra[a] || ""}
                      onChange={(e) =>
                        patch({ extra: { ...v.extra, [a]: e.target.value } })
                      }
                    />
                  </label>
                ))}
              </>
            )}
            {k !== "project" && (
              <label>
                关联项目
                <select
                  value={v.project}
                  onChange={(e) => patch({ project: e.target.value })}
                >
                  <option value="">不关联</option>
                  {all
                    .filter((x) => x.kind === "project")
                    .map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.title}
                      </option>
                    ))}
                </select>
              </label>
            )}
            {k === "custom" ? (
              <label>
                所属栏目
                <select
                  required
                  value={v.group}
                  onChange={(e) => patch({ group: e.target.value, extra: {} })}
                >
                  <option value="">请选择</option>
                  {Object.keys(prefs.fields || {}).map((g) => (
                    <option key={g}>{g}</option>
                  ))}
                </select>
              </label>
            ) : (
              <label>
                {k === "image" ? "相册" : "分类"}
                <input
                  list="groups"
                  value={v.group}
                  onChange={(e) => patch({ group: e.target.value })}
                />
                <datalist id="groups">
                  {groups.map((a) => (
                    <option key={a}>{a}</option>
                  ))}
                </datalist>
                {v.group && <Category name={v.group} />}
              </label>
            )}
            <label>
              标签
              <input
                placeholder="空格、逗号或顿号分开"
                value={v.tags}
                onChange={(e) => patch({ tags: e.target.value })}
              />
              <Tags value={v.tags} style={prefs.tagStyle} />
            </label>
            {k === "custom" &&
              prefs.fields?.[v.group]?.map((a) => (
                <label key={a}>
                  {a}
                  <input
                    value={v.extra[a] || ""}
                    onChange={(e) =>
                      patch({ extra: { ...v.extra, [a]: e.target.value } })
                    }
                  />
                </label>
              ))}
          </div>
          {rich && (
            <div className="flex gap-3 items-center flex-wrap">
              <b>正文</b>
              <button
                className="chip"
                type="button"
                onClick={() => toggle(!raw)}
              >
                {raw ? "富文本编辑" : "Markdown"}
              </button>
              <button
                type="button"
                title="插入图片"
                onClick={() => imageInput.current?.click()}
              >
                <ImagePlus /> 插入图片
              </button>
              <input
                type="file"
                hidden
                ref={imageInput}
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  run(async () => {
                    wait(true);
                    try {
                      const data = new FormData();
                      data.append("photo", f);
                      const pic = await api("upload", data);
                      patch({
                        body: v.body + "\n\n![插图](" + photo(pic.id) + ")\n",
                      });
                      tick(rev + 1);
                      await refresh();
                    } finally {
                      wait(false);
                    }
                  });
                }}
              />
              <button
                type="button"
                title="导出 Markdown"
                onClick={() =>
                  download(
                    (v.title || "记录") + ".md",
                    "# " + v.title + "\n\n" + v.body,
                  )
                }
              >
                <Download />
              </button>
              {v.id && (
                <button
                  type="button"
                  title="历史版本"
                  onClick={() =>
                    run(async () => {
                      const rows = await api("history/" + v.id);
                      if (!rows.length)
                        alert(
                          "目前只有一个版本。继续编辑并保存后，这里会显示历史版本。",
                        );
                      history(rows);
                    })
                  }
                >
                  <History /> 版本
                </button>
              )}
            </div>
          )}
          {versions.length > 0 && (
            <select
              defaultValue=""
              onChange={(e) => {
                if (e.target.value !== "") {
                  patch({
                    body: versions[+e.target.value].body,
                    title: versions[+e.target.value].title,
                  });
                  tick(rev + 1);
                }
              }}
            >
              <option value="">选择历史标题与正文，保存后生效</option>
              {versions.map((a, i) => (
                <option key={i} value={i}>
                  {new Date(a.updated).toLocaleString()} · {a.title}
                </option>
              ))}
            </select>
          )}
          {rich && !raw ? (
            <Rich
              key={rev}
              value={v.body}
              onChange={(body) => patch({ body })}
            />
          ) : (
            <textarea
              placeholder={raw ? "输入 Markdown 正文" : "添加备注…"}
              rows={rich ? 10 : 3}
              value={v.body}
              onChange={(e) => patch({ body: e.target.value })}
            />
          )}
          {related.length > 0 && (
            <div className="flex flex-wrap gap-2 items-center">
              关联内容
              {related.map((x) => (
                <button
                  type="button"
                  className="chip"
                  key={x.id}
                  onClick={() => {
                    if (v === init) open(x);
                    else alert("请先保存当前项目");
                  }}
                >
                  {x.title}
                  <ArrowUpRight />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="bar">
          {v.id && (
            <button
              type="button"
              className="danger"
              disabled={busy}
              onClick={() => submit(true)}
            >
              <Trash2 />
              移入回收站
            </button>
          )}
          <span className="grow" />
          <button type="button" disabled={busy} onClick={quit}>
            取消
          </button>
          <button className="primary" disabled={busy}>
            {busy ? "处理中…" : "保存"}
          </button>
        </div>
      </form>
    </div>
  );
}
