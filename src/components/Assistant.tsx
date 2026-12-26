import { useEffect, useState, useRef } from "react";
import { Sparkles, Send, RefreshCw, Plus, Trash2 } from "lucide-react";
import { blank, type Entry, type Msg, type Preferences } from "@/lib/model";
import { api } from "@/lib/client";
export default function Assistant({
  all,
  prefs,
  update,
  refresh,
  run,
  initial,
  trash,
}: {
  all: Entry[];
  prefs: Preferences;
  update: (p: Preferences) => Promise<void>;
  refresh: () => Promise<void>;
  run: (f: () => Promise<void>) => void;
  initial?: Entry;
  trash: (x: Entry) => Promise<void>;
}) {
  const [models, setModels] = useState<string[]>([]),
    [status, report] = useState("正在连接本机 Ollama…"),
    [model, choose] = useState(prefs.model || "qwen2.5:14b"),
    [prompt, persona] = useState(prefs.prompt || "请用自然、简洁的中文回复。"),
    [v, edit] = useState(initial || blank("chat")),
    [q, type] = useState(""),
    [busy, wait] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  function check() {
    report("正在连接本机 Ollama…");
    api("models")
      .then((names: string[]) => {
        const local = names.filter((m) => !/cloud/i.test(m));
        setModels(local);
        if (!local.includes(model)) choose(local[0] || "");
        report(local.length ? "已连接本机 Ollama" : "暂无可用的本地模型");
      })
      .catch((e) => report(e.message));
  }
  useEffect(check, []);
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "nearest" });
  }, [v]);
  async function send() {
    if (!q.trim() || !model || busy) return;
    wait(true);
    const messages: Msg[] = [...v.messages, { role: "user", content: q }];
    let text = "";
    try {
      const r = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-hub": "1" },
        body: JSON.stringify({ model, messages, prompt }),
      });
      if (!r.ok || !r.body) throw Error((await r.json()).error || "请求失败");
      const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
      let buf = "";
      const preview = (): Entry => ({
        ...v,
        title: v.title || q.trim().slice(0, 60),
        messages: [...messages, { role: "assistant", content: text }],
      });
      edit(preview());
      while (true) {
        const { done, value } = await reader.read();
        buf += value || "";
        const lines = buf.split("\n");
        buf = done ? "" : lines.pop() || "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const data = JSON.parse(line);
          if (data.error) throw Error(data.error);
          text += data.message?.content || "";
        }
        edit(preview());
        if (done) break;
      }
      if (!text) throw Error("模型未返回回复");
      edit(await api("save", preview()));
      type("");
      await refresh();
    } catch (e) {
      edit(v);
      throw e;
    } finally {
      wait(false);
    }
  }
  return (
    <div className="chat">
      <section className="panel stack">
        <div className="flex justify-between">
          <b>模型设置</b>
          <button title="重新连接" onClick={check}>
            <RefreshCw />
          </button>
        </div>
        <small>{status}</small>
        <select value={model} onChange={(e) => choose(e.target.value)}>
          {models.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
        <label>
          人设与提示词
          <textarea
            rows={4}
            value={prompt}
            onChange={(e) => persona(e.target.value)}
          />
        </label>
        <button
          className="chip"
          onClick={() => run(() => update({ prompt, model }))}
        >
          保存设置
        </button>
        <button
          className="primary"
          disabled={busy}
          onClick={() => {
            edit(blank("chat"));
            type("");
          }}
        >
          <Plus />
          新对话
        </button>
        {all
          .filter((x) => x.kind === "chat")
          .map((x) => (
            <div key={x.id} className="flex gap-1">
              <button
                className="grow min-w-0"
                disabled={busy}
                onClick={() => edit(x)}
              >
                <span className="truncate">{x.title}</span>
              </button>
              <button
                title="删除对话"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await trash(x);
                    if (v.id === x.id) edit(blank("chat"));
                  })
                }
              >
                <Trash2 />
              </button>
            </div>
          ))}
      </section>
      <section className="panel flex flex-col gap-4 min-w-0">
        <div className="messages">
          {!v.messages.length && (
            <div className="empty">
              <Sparkles />
              想从哪里开始？
              <small>仅发送当前对话和提示词，其他记录不会自动读取。</small>
            </div>
          )}
          {v.messages.map((m, i) => (
            <p className={m.role} key={i}>
              {m.content || "思考中…"}
            </p>
          ))}
          <div ref={bottom} />
        </div>
        <form
          className="flex gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            run(send);
          }}
        >
          <textarea
            rows={2}
            disabled={busy}
            value={q}
            placeholder="输入消息…"
            onChange={(e) => type(e.target.value)}
          />
          <button
            className="primary"
            disabled={busy || !q.trim() || !models.length}
          >
            <Send />
            发送
          </button>
        </form>
      </section>
    </div>
  );
}
