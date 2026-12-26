"use client";
import { useEditor, EditorContent } from "@tiptap/react";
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
}: {
  value: string;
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
    onUpdate: ({ editor }) => onChange(editor.getMarkdown()),
  });
  return (
    <div className="rich">
      {ed && (
        <div className="flex gap-1 flex-wrap">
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
      <EditorContent editor={ed} />
    </div>
  );
}
