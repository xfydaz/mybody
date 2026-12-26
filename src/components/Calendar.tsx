import { ChevronLeft, ChevronRight } from "lucide-react";
import { iso, type Entry } from "@/lib/model";
import { occurrence } from "@/lib/client";
export function Calendar({
  day,
  pick,
  items,
}: {
  day: string;
  pick: (s: string, clicked?: boolean) => void;
  items: Entry[];
}) {
  const date = new Date(day + "T12:00:00"),
    y = date.getFullYear(),
    m = date.getMonth(),
    off = (new Date(y, m, 1).getDay() + 6) % 7;
  const change = (delta: number) => pick(iso(new Date(y, m + delta, 1)));
  return (
    <div className="calendar">
      <div className="flex items-center justify-between">
        <b>
          {y} 年 {m + 1} 月
        </b>
        <div className="flex">
          <button
            className="square"
            aria-label="上个月"
            onClick={() => change(-1)}
          >
            <ChevronLeft />
          </button>
          <button onClick={() => pick(iso())}>今天</button>
          <button
            className="square"
            aria-label="下个月"
            onClick={() => change(1)}
          >
            <ChevronRight />
          </button>
        </div>
      </div>
      <div className="dates">
        {[..."一二三四五六日"].map((d) => (
          <small key={d}>{d}</small>
        ))}
        {Array.from(
          {
            length: Math.ceil((off + new Date(y, m + 1, 0).getDate()) / 7) * 7,
          },
          (_, i) => {
            const d = new Date(y, m, 1 - off + i),
              s = iso(d);
            return (
              <button
                key={s}
                aria-label={s}
                className={[
                  day === s ? "chosen" : "",
                  s === iso() ? "today" : "",
                  d.getMonth() !== m ? "muted" : "",
                  items.some((v) => occurrence(v, s)) ? "dot" : "",
                ].join(" ")}
                onClick={() => pick(s, true)}
              >
                {d.getDate()}
              </button>
            );
          },
        )}
      </div>
    </div>
  );
}
