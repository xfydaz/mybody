import { db, write, transaction } from "./db";
import { blank, iso, type Entry, type Kind } from "./model";
function table() {
  const sql = db();
  sql.exec(
    "CREATE TABLE IF NOT EXISTS examples (id TEXT PRIMARY KEY REFERENCES records(id) ON DELETE CASCADE, stamp INTEGER NOT NULL)",
  );
  return sql;
}
export function exampleIds() {
  return table()
    .prepare("SELECT id FROM examples")
    .all()
    .map((x) => x.id);
}
export function examples(remove: boolean, today: string) {
  const sql = table();
  return transaction(() => {
    const existing = exampleIds();
    if (remove) {
      // Edited examples are user-owned. Keep them and any project they still reference.
      const safe = sql
        .prepare(
          `SELECT r.id FROM records r JOIN examples e ON r.id=e.id AND e.stamp=r.updated`,
        )
        .all()
        .map((x) => String(x.id));
      const linked = sql
        .prepare(
          "SELECT id,json_extract(content,'$.project') project FROM records",
        )
        .all();
      const keep = new Set(
        linked
          .filter((x) => !safe.includes(String(x.id)))
          .map((x) => x.project),
      );
      for (const id of safe.filter((id) => !keep.has(id))) {
        sql.prepare("DELETE FROM lookup WHERE id=?").run(id);
        sql.prepare("DELETE FROM drafts WHERE key=?").run(id);
        sql.prepare("DELETE FROM records WHERE id=?").run(id);
      }
      sql.exec("DELETE FROM examples");
      return { removed: true };
    }
    if (existing.length) return { added: 0 };
    const date = (add: number) => {
      const d = new Date(today + "T12:00:00");
      d.setDate(d.getDate() + add);
      return iso(d);
    };
    function add(k: Kind, title: string, attrs: Partial<Entry>) {
      const v = write({ ...blank(k, today), title, ...attrs });
      sql.prepare("INSERT INTO examples VALUES(?,?)").run(v.id, v.updated);
      return v.id;
    }
    const walk = add("project", "周末城市漫游", {
      progress: 35,
      date: date(8),
      tags: "摄影 徒步",
      group: "旅行",
      body: "挑三条有树荫的小路，做一份可以随时出发的步行地图。",
    });
    const garden = add("project", "阳台小花园", {
      progress: 60,
      date: date(6),
      group: "生活",
      tags: "植物 观察",
      body: "给薄荷、迷迭香和茉莉留一块光照合适的位置。",
    });
    const studio = add("project", "个人网站改版", {
      progress: 82,
      date: date(3),
      group: "开发",
      tags: "界面设计 前端",
      url: "https://nextjs.org/",
      body: "整理首页的常用入口，完成移动端交互和配色测试。",
    });
    add("project", "四季摄影集", {
      progress: 100,
      group: "摄影",
      tags: "已完成 影像",
      body: "把春天到冬天的街景收进四个小章节。",
    });
    for (const [title, url, group, tags, body] of [
      [
        "故宫博物院",
        "https://www.dpm.org.cn/",
        "文化",
        "博物馆 展览",
        "逛逛数字文物库，收藏喜欢的展览。",
      ],
      [
        "MDN Web Docs",
        "https://developer.mozilla.org/zh-CN/",
        "开发",
        "前端 文档",
        "浏览器接口、CSS 和 JavaScript 参考手册。",
      ],
      [
        "中国天气网",
        "https://www.weather.com.cn/",
        "生活",
        "出行 天气",
        "出发之前看看未来一周的天气。",
      ],
      [
        "Unsplash",
        "https://unsplash.com/",
        "摄影",
        "图库 灵感",
        "收集自然光线和街头构图的灵感。",
      ],
      [
        "Figma",
        "https://www.figma.com/",
        "设计",
        "原型 协作",
        "从线框到可交互的页面原型。",
      ],
      [
        "OpenStreetMap",
        "https://www.openstreetmap.org/",
        "旅行",
        "路线 地图",
        "规划周末的步行路线与沿途休息点。",
      ],
      [
        "GitHub",
        "https://github.com/",
        "开发",
        "代码 开源",
        "查找开源项目，管理自己的代码。",
      ],
      [
        "Coolors",
        "https://coolors.co/",
        "设计",
        "配色 灵感",
        "搭配柔和的纸张底色与强调色。",
      ],
    ])
      add("bookmark", title, {
        url,
        group,
        tags,
        body,
        project: group === "开发" ? studio : group === "旅行" ? walk : "",
      });
    add("task", "给阳台的薄荷浇水", {
      project: garden,
      done: true,
      time: "08:30",
    });
    add("task", "检查首页的手机布局", {
      project: studio,
      priority: "重要",
      time: "15:30",
    });
    add("task", "整理周末的散步路线", { project: walk, time: "19:00" });
    add("event", "河畔摄影散步", {
      project: walk,
      date: date(2),
      time: "16:00",
    });
    add("note", "配色灵感 · 午后的窗台", {
      project: studio,
      group: "设计",
      tags: "配色 灵感",
      body: "用暖白做纸张，鼠尾草绿做重点，留一点陶土色标记日期。",
    });
    add("diary", "小路尽头的面包店", {
      date: date(-1),
      mood: "放松",
      weather: "晴",
      tags: "散步 日常",
      body: "拐过最后一条巷子，正好赶上第一炉面包出炉。",
    });
    return { added: exampleIds().length };
  });
}
