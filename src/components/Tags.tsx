import type { CSSProperties } from "react";
import type { Preferences } from "@/lib/model";
export const styles = {
  soft: "柔和彩底",
  outline: "彩色描边",
  flag: "书签色条",
  dot: "圆点极简",
};
export function splitTags(value: string) {
  return Array.from(
    new Set(
      value
        .split(/[\s,，、;；]+/)
        .map((s) => s.replace(/^#/, ""))
        .filter(Boolean),
    ),
  );
}
export function hash(s: string) {
  let x = 0;
  for (const ch of s.normalize().toLowerCase())
    x = (Math.imul(x, 31) + ch.codePointAt(0)!) >>> 0;
  return x;
}
export function tone(value: string): CSSProperties {
  const hues = [153, 19, 216, 272, 42, 346, 185, 91, 241, 317, 65, 5];
  const n = hash(value);
  const h = value ? hues[n % hues.length] + (n % 11) - 5 : 38;
  return {
    "--wash": "hsl(" + h + " " + (value ? 39 : 16) + "% 89%)",
    "--accent": "hsl(" + h + " " + (value ? 36 : 10) + "% 44%)",
    "--deep": "hsl(" + h + " " + (value ? 40 : 12) + "% 29%)",
  } as CSSProperties;
}
export function Tags({
  value,
  style = "soft",
  limit = 8,
}: {
  value: string;
  style?: Preferences["tagStyle"];
  limit?: number;
}) {
  const tags = splitTags(value);
  return tags.length ? (
    <span className={"pills " + style}>
      {tags.slice(0, limit).map((t) => (
        <span key={t} style={tone(t)}>
          {t}
        </span>
      ))}
      {tags.length > limit && <small>+{tags.length - limit}</small>}
    </span>
  ) : null;
}
export function Category({ name }: { name: string }) {
  return (
    <span className="category" style={useTone(name)}>
      <i />
      {name || "未分类"}
    </span>
  );
}
import { createContext, useContext } from "react";
export const Palette = createContext<Record<string, number>>({});
export function useTone(group: string) {
  const hues = useContext(Palette),
    h = hues[group];
  return typeof h === "number"
    ? ({
        "--wash": "hsl(" + h + " 39% 89%)",
        "--accent": "hsl(" + h + " 35% 44%)",
        "--deep": "hsl(" + h + " 41% 29%)",
      } as CSSProperties)
    : tone(group);
}
