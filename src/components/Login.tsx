import { useState } from "react";
import { ArrowRight, LockKeyhole, UserRound, Eye, EyeOff } from "lucide-react";
import { api } from "@/lib/client";
export default function Login({
  setup,
  invite,
  refresh,
}: {
  setup: boolean;
  invite?: boolean;
  refresh: () => Promise<void>;
}) {
  const [busy, wait] = useState(false),
    [error, report] = useState(""),
    [show, reveal] = useState(false);
  return (
    <main className="login">
      <div className="welcome panel">
        <div className="scene">
          <div className="brand">
            <img src="/icon.svg" alt="" />
            我的小屋
          </div>
          <div className="intro">
            <h1>
              留一点空间，
              <br />
              给自己的生活。
            </h1>
            <p>记下灵感，安排日常，收藏所爱。</p>
          </div>
          <img className="land" alt="" src="/cottage.svg" />
        </div>
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            wait(true);
            report("");
            try {
              if (setup && form.get("password") !== form.get("confirm"))
                throw Error("两次密码不一致");
              await api(setup ? "setup" : "login", Object.fromEntries(form));
              await refresh();
            } catch (err) {
              report((err as Error).message);
            } finally {
              wait(false);
            }
          }}
        >
          <div>
            <h2>{setup ? "创建私人空间" : "欢迎回来"}</h2>
            <p>
              {setup
                ? "首次使用，为自己设置唯一的私人账号。"
                : "登录后继续上次的记录。"}
            </p>
          </div>
          <label>
            用户名
            <span className="inputrow">
              <UserRound />
              <input
                required
                autoComplete="username"
                name="name"
                maxLength={32}
                placeholder="你的名字"
              />
            </span>
          </label>
          <label>
            密码
            <span className="inputrow">
              <LockKeyhole />
              <input
                name="password"
                type={show ? "text" : "password"}
                minLength={10}
                maxLength={128}
                autoComplete={setup ? "new-password" : "current-password"}
                required
                placeholder="至少 10 位"
              />
              <button
                title="显示或隐藏密码"
                type="button"
                onClick={() => reveal(!show)}
              >
                {show ? <EyeOff /> : <Eye />}
              </button>
            </span>
          </label>
          {setup && (
            <label>
              确认密码
              <span className="inputrow">
                <LockKeyhole />
                <input
                  name="confirm"
                  type={show ? "text" : "password"}
                  required
                  autoComplete="new-password"
                  placeholder="再输入一次"
                />
              </span>
            </label>
          )}
          {setup && invite && (
            <label>
              初始化码
              <input
                type="password"
                name="invite"
                required
                autoComplete="off"
                placeholder="仅首次使用，见服务器部署信息"
              />
            </label>
          )}
          {error && (
            <div className="danger" role="alert">
              {error}
            </div>
          )}
          <button disabled={busy} className="primary">
            {busy ? "请稍候…" : setup ? "创建我的小屋" : "登录"} <ArrowRight />
          </button>
        </form>
      </div>
    </main>
  );
}
