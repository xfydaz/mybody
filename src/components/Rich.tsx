"use client";
import { useEffect, type RefObject } from "react";
import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Markdown } from "@tiptap/markdown";
import Image from "@tiptap/extension-image";
import {
  Bold,
  Italic,
  Heading2,
  List,
  Quote,
  Code2,
  Undo,
  Redo,
} from "lucide-react";
export default function Rich({
  value,
  onChange,
  instance,
  extra,
}: {
  value: string;
  instance?: RefObject<Editor | null>;
  extra?: React.ReactNode;
  onChange: (text: string) => void;
}) {
  const ed = useEditor({
    extensions: [
      StarterKit.configure({ link: { openOnClick: false } }),
      Markdown,
      Image,
    ],
    content: value,
    contentType: "markdown",
    immediatelyRender: false,
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-label": "正文",
        "aria-multiline": "true",
      },
      scrollMargin: 24,
      scrollThreshold: 14,
    },
    onUpdate: ({ editor }) => onChange(editor.getMarkdown()),
  });
  useEffect(() => {
    if (!instance) return;
    instance.current = ed;
    return () => {
      instance.current = null;
    };
  }, [ed, instance]);
  return (
    <div className="rich">
      {ed && (
        <div
          className="format-row flex gap-1 flex-wrap"
          onMouseDown={(e) => e.preventDefault()}
        >
          {extra}
          {[Bold, Italic, Heading2, List, Quote, Code2, Undo, Redo].map(
            (Icon, i) => (
              <button
                type="button"
                className="square"
                title={
                  [
                    "加粗",
                    "斜体",
                    "标题",
                    "列表",
                    "引用",
                    "代码块",
                    "撤销",
                    "重做",
                  ][i]
                }
                key={i}
                onClick={() => {
                  const c = ed.chain().focus();
                  [
                    () => c.toggleBold(),
                    () => c.toggleItalic(),
                    () => c.toggleHeading({ level: 2 }),
                    () => c.toggleBulletList(),
                    () => c.toggleBlockquote(),
                    () => c.toggleCodeBlock(),
                    () => c.undo(),
                    () => c.redo(),
                  ]
                    [i]()
                    .run();
                }}
              >
                <Icon />
              </button>
            ),
          )}
        </div>
      )}
      <EditorContent className="rich-body" editor={ed} />
    </div>
  );
}
