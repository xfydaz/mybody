"use client";
import { useEffect, useState, useRef } from "react";
import {
  Sparkles,
  ArrowUp,
  RefreshCw,
  Plus,
  Trash2,
  Settings2,
  Maximize2,
  X,
  Copy,
  Check,
  Square,
  Cloud,
  HardDrive,
  ChevronDown,
} from "lucide-react";
import { blank, type Entry, type Msg, type Preferences } from "@/lib/model";
import { providers, type Configs, type Source } from "@/lib/providers";
import { api } from "@/lib/client";
type Props = {
  all: Entry[];
  prefs: Preferences;
  update: (p: Preferences) => Promise<void>;
  refresh: () => Promise<void>;
  run: (f: () => Promise<void>) => void;
  initial?: Entry;
  trash: (x: Entry) => Promise<void>;
  compact?: boolean;
  expand?: (v: Entry) => void;
};
const sources = Object.keys(providers) as Source[];
const quick = [
  ["今日计划", "帮我安排今天的时间，先问我今天必须完成的三件事。"],
  ["写个段子", "写三条像朋友随手发的中文日常段子，每条不超过两句话。"],
  ["整理灵感", "帮我把下面的想法整理成具体步骤："],
];
async function stream(r: Response, append: (s: string) => void) {
  if (!r.ok || !r.body) throw Error((await r.json()).error || "模型请求失败");
  if (r.headers.get("content-type")?.includes("application/json")) {
    const result = await r.json();
    append(result.choices?.[0]?.message?.content || "");
    return;
  }
  const read = r.body.pipeThrough(new TextDecoderStream()).getReader();
  const sse = r.headers.get("content-type")?.includes("text/event-stream");
  let buffer = "";
  try {
    while (true) {
      const { value, done } = await read.read();
      buffer += value || "";
      const lines = buffer.split("\n");
      buffer = done ? "" : lines.pop() || "";
      for (const part of lines) {
        let line = part.trim();
        if (sse) {
          if (!line.startsWith("data:")) continue;
          line = line.slice(5).trim();
        }
        if (!line) continue;
        if (line === "[DONE]") return;
        const packet = JSON.parse(line);
        if (packet.error) throw Error("接口返回错误，请检查模型和服务额度");
        const chunk = sse
          ? packet.choices?.[0]?.delta?.content
          : packet.message?.content;
        if (typeof chunk === "string") append(chunk);
      }
      if (done) break;
    }
  } finally {
    await read.cancel().catch(() => {});
  }
}
export default function Assistant({
  all,
  prefs,
  update,
  refresh,
  run,
  initial,
  trash,
  compact = false,
  expand,
}: Props) {
  const [source, setSource] = useState<Source>(prefs.provider || "ollama");
  const [configs, config] = useState<Configs>();
  const [models, setModels] = useState<string[]>([]),
    [status, report] = useState("正在连接 Ollama…");
  const [local, setLocal] = useState(
    prefs.provider && prefs.provider !== "ollama"
      ? ""
      : prefs.model || "qwen2.5:14b",
  );
  const [prompt, persona] = useState(
    prefs.prompt || "请用自然、简洁的中文回复。",
  );
  const [v, edit] = useState(initial || blank("chat")),
    [q, type] = useState(""),
    [busy, wait] = useState(false);
  const [settings, show] = useState(false),
    [copied, copy] = useState(-1),
    [error, fail] = useState(""),
    [saving, lock] = useState(false);
  const [draft, pick] = useState<Source>(source),
    [key, secret] = useState(""),
    [url, endpoint] = useState(""),
    [name, modelName] = useState(""),
    [instruction, write] = useState(prompt);
  const stop = useRef<AbortController | null>(null),
    input = useRef<HTMLTextAreaElement>(null),
    history = useRef<HTMLDivElement>(null);
  const cloud = source !== "ollama";
  const selected = source === "ollama" ? undefined : configs?.[source];
  const model = source === "ollama" ? local : selected?.model;
  const ready = source === "ollama" ? models.includes(local) : selected?.ready;
  function check() {
    report("正在连接 Ollama…");
    api("models")
      .then((names: string[]) => {
        const list = names.filter((n) => !/cloud/i.test(n));
        setModels(list);
        setLocal((old) => (list.includes(old) ? old : list[0] || ""));
        report(list.length ? "已连接本机 Ollama" : "请先下载本地模型");
      })
      .catch(() => {
        setModels([]);
        report("本机 Ollama 未连接");
      });
  }
  useEffect(() => {
    api("providers")
      .then(config)
      .catch((e) => fail(e.message));
    check();
    return () => stop.current?.abort();
  }, []);
  useEffect(() => {
    const el = history.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [v]);
  function switchDraft(s: Source) {
    pick(s);
    secret("");
    fail("");
    if (s === "ollama") {
      endpoint("");
      modelName(local);
      return;
    }
    const cfg = configs?.[s];
    endpoint(cfg?.url || providers[s].url);
    modelName(cfg?.model || providers[s].models[0] || "");
  }
  function setup() {
    switchDraft(source);
    write(prompt);
    show(true);
  }
  function reset() {
    edit(blank("chat"));
    type("");
    fail("");
    copy(-1);
  }
  async function apply(remove = false) {
    if (saving) return;
    lock(true);
    fail("");
    try {
      let s = draft;
      if (s !== "ollama") {
        if (remove && !confirm("删除此服务在本机保存的接口配置？")) return;
        const result = await api("providers", {
          provider: s,
          key,
          url,
          model: name,
          remove,
        });
        config(result);
        if (remove) s = "ollama";
      }
      const next =
        s === "ollama" ? (remove ? local : name || local) : name.trim();
      await update({ provider: s, model: next, prompt: instruction });
      if (s !== source || (s === "custom" && configs?.custom.url !== url))
        reset();
      setSource(s);
      if (s === "ollama") setLocal(next);
      persona(instruction);
      secret("");
      show(false);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      lock(false);
    }
  }
  async function send() {
    if (!q.trim() || busy || !model || !ready) return;
    if (v.messages.length >= 200) {
      fail("对话已满，请开启新对话");
      return;
    }
    if (
      cloud &&
      v.messages.length &&
      v.extra.providerUrl !== selected?.url &&
      !confirm(
        "继续后会将本对话最近的消息发送到 " + selected?.url + "，是否继续？",
      )
    )
      return;
    const previous = v;
    const messages: Msg[] = [
      ...v.messages,
      { role: "user", content: q.trim() },
    ];
    let text = "";
    const preview = (): Entry => ({
      ...v,
      title: v.title || q.trim().slice(0, 60),
      messages: [...messages, { role: "assistant", content: text }],
      extra: { provider: source, providerUrl: selected?.url || "", model },
    });
    const controller = new AbortController();
    stop.current = controller;
    wait(true);
    fail("");
    edit(preview());
    try {
      const r = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-hub": "1" },
        body: JSON.stringify({
          provider: source,
          url: selected?.url,
          model,
          messages,
          prompt,
        }),
        signal: controller.signal,
      });
      if (r.status === 401) {
        window.dispatchEvent(new Event("expired"));
        return;
      }
      await stream(r, (t) => {
        text += t;
        edit(preview());
      });
      if (!text) throw Error("没有收到正文，请检查模型名称和兼容格式");
      const saved = await api("save", preview());
      edit(saved);
      type("");
      run(refresh);
    } catch (e) {
      edit(previous);
      fail(
        controller.signal.aborted ? "已停止，输入已保留" : (e as Error).message,
      );
    } finally {
      wait(false);
      stop.current = null;
    }
  }
  const label = providers[source].name;
  const messages = (
    <div className="messages" ref={history} aria-live="polite">
      {!v.messages.length && !compact && (
        <div className="empty">
          <Sparkles />
          今天想聊点什么？<small>只发送当前对话最近 20 条消息和提示词。</small>
        </div>
      )}
      {v.messages.map((m, i) => (
        <div className={"bubble " + m.role} key={i}>
          {m.content || (
            <span className="thinking">
              <i />
              <i />
              <i />
            </span>
          )}
          {m.role === "assistant" && m.content && !busy && (
            <button
              title="复制回答"
              onClick={() =>
                run(async () => {
                  await navigator.clipboard.writeText(m.content);
                  copy(i);
                  setTimeout(() => copy(-1), 1800);
                })
              }
            >
              {copied === i ? <Check /> : <Copy />}
            </button>
          )}
        </div>
      ))}
    </div>
  );
  const panel = (
    <section className={"panel copilot " + (compact ? "quickai" : "")}>
      <div className="aihead">
        <span className="spark">
          <Sparkles />
        </span>
        <h2>AI 助手</h2>
        <button
          className="source-pill"
          disabled={busy}
          title="模型设置"
          onClick={setup}
        >
          {cloud ? <Cloud /> : <HardDrive />}
          <span>
            {label}
            {model ? " · " + model : ""}
          </span>
          <ChevronDown />
        </button>
        <span className="grow" />
        {v.messages.length > 0 && (
          <button
            title="新对话"
            className="square"
            disabled={busy}
            onClick={reset}
          >
            <Plus />
          </button>
        )}
        <button
          className="square"
          title="配置接口"
          disabled={busy}
          onClick={setup}
        >
          <Settings2 />
        </button>
        {compact && (
          <button
            className="square"
            title="完整对话与历史"
            disabled={busy}
            onClick={() => expand?.(v)}
          >
            <Maximize2 />
          </button>
        )}
      </div>
      {(!compact || v.messages.length > 0) && messages}
      <form
        className="ask"
        onSubmit={(e) => {
          e.preventDefault();
          if (!ready) setup();
          else send();
        }}
      >
        <textarea
          aria-label="向 AI 提问"
          ref={input}
          rows={compact ? 1 : 2}
          maxLength={20000}
          disabled={busy}
          value={q}
          placeholder="问点什么，或把想法交给我整理…"
          onChange={(e) => type(e.target.value)}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
        />
        {busy ? (
          <button
            type="button"
            title="停止回答"
            className="primary send"
            onClick={() => stop.current?.abort()}
          >
            <Square />
          </button>
        ) : (
          <button
            title={ready ? "发送" : "设置模型"}
            disabled={!!ready && !q.trim()}
            className="primary send"
          >
            {ready ? <ArrowUp /> : "配置"}
          </button>
        )}
      </form>
      <div className="ai-foot">
        {!v.messages.length &&
          quick.map(([s, p]) => (
            <button
              key={s}
              onClick={() => {
                type(p);
                input.current?.focus();
              }}
            >
              {s}
            </button>
          ))}
        <span className="grow" />
        <small>
          {cloud
            ? "将发送到 " + (selected?.url || label) + " · 按服务商计费"
            : ready
              ? "仅本机处理"
              : status}
        </small>
      </div>
      {error && !settings && (
        <small className="danger" role="alert">
          {error}
        </small>
      )}
    </section>
  );
  return (
    <>
      {compact ? (
        panel
      ) : (
        <div className="chat">
          <section className="panel stack">
            <button className="primary" disabled={busy} onClick={reset}>
              <Plus />
              新对话
            </button>
            <b>历史会话</b>
            {all
              .filter((x) => x.kind === "chat")
              .map((x) => (
                <div key={x.id} className="flex gap-1">
                  <button
                    disabled={busy}
                    className="grow min-w-0"
                    onClick={() => {
                      edit(x);
                      fail("");
                      type("");
                    }}
                  >
                    <span className="truncate">{x.title}</span>
                  </button>
                  <button
                    title="删除对话"
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await trash(x);
                        if (v.id === x.id) reset();
                      })
                    }
                  >
                    <Trash2 />
                  </button>
                </div>
              ))}
          </section>
          {panel}
        </div>
      )}
      {settings && (
        <div className="veil">
          <form
            role="dialog"
            aria-label="模型设置"
            className="modal ai-settings"
            onSubmit={(e) => {
              e.preventDefault();
              apply();
            }}
          >
            <div className="bar">
              <h2>模型设置</h2>
              <button
                type="button"
                title="关闭"
                onClick={() => {
                  show(false);
                  secret("");
                  fail("");
                }}
              >
                <X />
              </button>
            </div>
            <div className="formbody">
              <div className="provider-options">
                {sources.map((s) => (
                  <button
                    className={s === draft ? "active" : ""}
                    type="button"
                    key={s}
                    onClick={() => switchDraft(s)}
                  >
                    {providers[s].name}
                  </button>
                ))}
              </div>
              {draft === "ollama" ? (
                <>
                  <div className="flex items-center gap-3">
                    <small>{status}</small>
                    <button title="重新连接" type="button" onClick={check}>
                      <RefreshCw />
                    </button>
                  </div>
                  <label>
                    本地模型
                    <select
                      value={name || local}
                      onChange={(e) => modelName(e.target.value)}
                    >
                      {models.map((m) => (
                        <option key={m}>{m}</option>
                      ))}
                    </select>
                  </label>
                </>
              ) : (
                <>
                  <label>
                    接口根地址
                    <input
                      type="url"
                      required
                      readOnly={draft !== "custom"}
                      value={url}
                      placeholder="https://api.example.com/v1"
                      onChange={(e) => {
                        endpoint(e.target.value);
                        secret("");
                      }}
                    />
                  </label>
                  <label>
                    模型名称
                    <input
                      list="ai-options"
                      required
                      maxLength={160}
                      value={name}
                      onChange={(e) => modelName(e.target.value)}
                      placeholder="填写服务商给出的模型 ID"
                    />
                    <datalist id="ai-options">
                      {providers[draft].models.map((m) => (
                        <option key={m}>{m}</option>
                      ))}
                    </datalist>
                  </label>
                  {draft === "deepseek" && (
                    <div className="flex flex-wrap gap-2">
                      {providers.deepseek.models.map((m) => (
                        <button
                          type="button"
                          className="chip"
                          key={m}
                          onClick={() => modelName(m)}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  )}
                  <label>
                    API Key
                    <input
                      autoComplete="off"
                      type="password"
                      disabled={configs?.[draft].env}
                      placeholder={
                        configs?.[draft].env
                          ? "来自本机环境变量"
                          : configs?.[draft].ready
                            ? "已保存，留空沿用原密钥"
                            : "输入该服务的 API Key"
                      }
                      value={key}
                      onChange={(e) => secret(e.target.value)}
                    />
                  </label>
                  <small>
                    {draft === "custom"
                      ? "使用兼容 OpenAI Chat Completions 的公共 HTTPS 地址。"
                      : ""}
                    密钥保存在本机独立文件，未加密，不随网站备份导出。只发送当前会话最近
                    20 条消息和提示词，费用由服务商收取。
                  </small>
                </>
              )}
              <label>
                人设与提示词
                <textarea
                  value={instruction}
                  maxLength={6000}
                  rows={3}
                  onChange={(e) => write(e.target.value)}
                />
              </label>
              {error && (
                <span role="alert" className="danger">
                  {error}
                </span>
              )}
            </div>
            <div className="bar">
              {draft !== "ollama" &&
                configs?.[draft].ready &&
                !configs[draft].env && (
                  <button
                    type="button"
                    className="danger"
                    disabled={saving}
                    onClick={() => apply(true)}
                  >
                    移除接口
                  </button>
                )}
              <span className="grow" />
              <button disabled={saving} className="primary">
                保存并使用
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
