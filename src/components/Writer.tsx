"use client";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import dynamic from "next/dynamic";
import type { Editor } from "@tiptap/react";
import {
  ArrowUpToLine,
  ArrowDownToLine,
  ChevronLeft,
  Settings2,
  ImagePlus,
  Star,
  Trash2,
  ChevronRight,
  BookOpen,
  NotebookPen,
  Check,
} from "lucide-react";
import { type Entry, singular } from "@/lib/model";
const Rich = dynamic(() => import("./Rich"), {
  ssr: false,
  loading: () => <small>正在打开编辑器…</small>,
});
type Props = {
  v: Entry;
  patch: (p: Partial<Entry>) => void;
  quit: () => void;
  busy: boolean;
  submit: (remove?: boolean) => void;
  draft: string;
  fields: ReactNode;
  tools: ReactNode;
  raw: boolean;
  toggle: (on: boolean) => void;
  rev: number;
  insert: () => void;
  imageHandler: RefObject<((url: string) => void) | null>;
};
export default function Writer({
  v,
  patch,
  quit,
  busy,
  submit,
  draft,
  fields,
  tools,
  raw,
  toggle,
  rev,
  insert,
  imageHandler,
}: Props) {
  const [details, show] = useState(false);
  useEffect(() => show(false), [raw]);
  const [jump, setJump] = useState<"top" | "end" | "">("");
  const layer = useRef<HTMLDivElement>(null),
    scroll = useRef<HTMLDivElement>(null),
    input = useRef<HTMLTextAreaElement>(null),
    editor = useRef<Editor | null>(null);
  const target = useRef<number | null>(null);
  const diary = v.kind === "diary";
  const label = (v.id ? "编辑" : "新建") + singular[v.kind];
  const chars = v.body
    .replace(/!\[[^\]]*\]\([^)]+\)/g, "")
    .replace(/\s/g, "").length;
  const checkScroll = () => {
    const el = scroll.current;
    if (!el || !el.clientHeight) return;
    const rest = el.scrollHeight - el.clientHeight - el.scrollTop;
    if (rest < 45) target.current = null;
    setJump(
      el.scrollHeight - el.clientHeight < 100 ? "" : rest > 60 ? "end" : "top",
    );
  };
  useLayoutEffect(() => {
    const el = layer.current!,
      pane = scroll.current!;
    const vv = window.visualViewport;
    let height = vv?.height ?? innerHeight;
    const resize = () => {
      const nextHeight = vv?.height ?? innerHeight;
      const shrinking = nextHeight < height;
      height = nextHeight;
      el.style.height = height + "px";
      el.style.top = (vv?.offsetTop ?? 0) + "px";
      const ed = editor.current;
      if (
        shrinking &&
        ed &&
        !ed.isDestroyed &&
        ed.isFocused &&
        !target.current
      ) {
        const caret = ed.view.coordsAtPos(ed.state.selection.head);
        const bounds = pane.getBoundingClientRect();
        if (caret.bottom > bounds.bottom - 16)
          pane.scrollTop += caret.bottom - bounds.bottom + 22;
      }
      checkScroll();
    };
    resize();
    const ro = new ResizeObserver(checkScroll);
    ro.observe(pane);
    ro.observe(pane.firstElementChild!);
    vv?.addEventListener("resize", resize);
    vv?.addEventListener("scroll", resize);
    window.addEventListener("resize", resize);
    return () => {
      ro.disconnect();
      vv?.removeEventListener("resize", resize);
      vv?.removeEventListener("scroll", resize);
      window.removeEventListener("resize", resize);
    };
  }, []);
  useLayoutEffect(() => {
    if (!raw || !input.current) return;
    const area = input.current,
      pane = scroll.current!;
    const fit = () => {
      if (!area.clientWidth) return;
      const y = pane.scrollTop;
      area.style.height = "auto";
      area.style.height = area.scrollHeight + "px";
      pane.scrollTop = y;
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [raw, v.body, details]);
  useEffect(() => {
    imageHandler.current = (url) => {
      show(false);
      if (raw && input.current) {
        const el = input.current;
        el.setRangeText(
          "\n\n![插图](" + url + ")\n",
          el.selectionStart,
          el.selectionEnd,
          "end",
        );
        patch({ body: el.value });
        el.focus();
      } else if (editor.current) {
        editor.current
          .chain()
          .focus()
          .setImage({ src: url, alt: "插图" })
          .run();
      } else patch({ body: v.body + "\n\n![插图](" + url + ")\n" });
    };
    return () => {
      imageHandler.current = null;
    };
  }, [raw, patch, imageHandler]);
  const toBody = (end = false) => {
    if (raw && input.current) {
      const el = input.current,
        pos = end ? el.value.length : 0;
      el.focus({ preventScroll: true });
      el.setSelectionRange(pos, pos);
    } else editor.current?.commands.focus(end ? "end" : "start");
  };
  const jumpPage = () => {
    const pane = scroll.current!;
    if (jump === "top") {
      target.current = pane.scrollTop;
      pane.scrollTop = 0;
    } else {
      const restore = target.current;
      target.current = null;
      if (restore === null) toBody(true);
      pane.scrollTop = restore ?? pane.scrollHeight;
    }
  };
  const jumpLabel =
    jump === "top"
      ? "回到文首"
      : target.current !== null
        ? "返回原位"
        : "到文末";
  const photoButton = (
    <button
      type="button"
      className="square"
      title="插入图片"
      disabled={busy}
      onClick={insert}
    >
      <ImagePlus />
    </button>
  );
  return (
    <div className="veil writer-layer" ref={layer}>
      <form
        className="modal writer"
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Escape") {
            e.preventDefault();
            if (details) show(false);
            else quit();
          }
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
            e.preventDefault();
            e.currentTarget.requestSubmit();
          }
        }}
      >
        <div className="writer-nav">
          <button
            type="button"
            className="square"
            aria-label={details ? "返回正文" : "关闭"}
            disabled={busy}
            onClick={() => (details ? show(false) : quit())}
          >
            <ChevronLeft />
          </button>
          <div className="writer-info">
            <b>{details ? singular[v.kind] + "详情" : label}</b>
            <small>
              {chars} 字{draft && " · " + draft}
            </small>
          </div>
          {jump && !details && (
            <button
              type="button"
              className="square"
              title={jumpLabel}
              aria-label={jumpLabel}
              onMouseDown={(e) => e.preventDefault()}
              onClick={jumpPage}
            >
              {jump === "top" ? <ArrowUpToLine /> : <ArrowDownToLine />}
            </button>
          )}
          <button
            type="button"
            className="square"
            title={details ? "返回写作" : "详情与更多"}
            aria-expanded={details}
            onClick={() => show(!details)}
          >
            {details ? <Check /> : <Settings2 />}
          </button>
          <button className="primary" disabled={busy}>
            {busy ? "稍候" : "保存"}
          </button>
        </div>
        <div className="manuscript" inert={details}>
          <div ref={scroll} className="paper-scroll" onScroll={checkScroll}>
            <div className="paper">
              <button
                type="button"
                className="paper-meta"
                onClick={() => show(true)}
              >
                {diary ? <BookOpen /> : <NotebookPen />}
                <span>
                  {[
                    diary ? v.date : v.group || "灵感笔记",
                    diary && v.mood,
                    diary && v.weather,
                    v.tags,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                <ChevronRight />
              </button>
              <input
                className="writing-title"
                placeholder="添加标题"
                aria-label="标题"
                value={v.title}
                required
                maxLength={180}
                enterKeyHint="next"
                onInvalid={() => {
                  show(false);
                  requestAnimationFrame(() =>
                    layer.current
                      ?.querySelector<HTMLInputElement>(".writing-title")
                      ?.focus(),
                  );
                }}
                onChange={(e) => patch({ title: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    toBody();
                  }
                }}
              />
              {raw ? (
                <>
                  <textarea
                    ref={input}
                    rows={1}
                    aria-label="Markdown 正文"
                    placeholder="输入 Markdown 正文"
                    value={v.body}
                    onChange={(e) => patch({ body: e.target.value })}
                  />
                  <div className="format-row">
                    {photoButton}
                    <button type="button" onClick={() => toggle(false)}>
                      返回富文本
                    </button>
                  </div>
                </>
              ) : (
                <Rich
                  key={rev}
                  instance={editor}
                  value={v.body}
                  onChange={(body) => patch({ body })}
                  extra={photoButton}
                />
              )}
            </div>
          </div>
        </div>
        <div
          className="writer-details"
          hidden={!details}
          onInvalid={() => show(true)}
        >
          <div className="writer-options">
            <button
              type="button"
              aria-pressed={v.pin}
              onClick={() => patch({ pin: !v.pin })}
            >
              <Star fill={v.pin ? "currentColor" : "none"} />
              {v.pin ? "已置顶" : "置顶"}
            </button>
            <button type="button" onClick={() => show(false)}>
              回到正文 <ChevronRight />
            </button>
          </div>
          {fields}
          <div className="writer-more">
            {tools}
            {v.id && (
              <button
                type="button"
                className="danger"
                disabled={busy}
                onClick={() => {
                  if (confirm("将这篇" + singular[v.kind] + "移入回收站？"))
                    submit(true);
                }}
              >
                <Trash2 />
                移入回收站
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}
