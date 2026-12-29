import React, { useEffect, useState } from "react";
import { api } from "./api.js";
import { Providers } from "./pages/Providers.js";
import { Knowledge } from "./pages/Knowledge.js";
import { Avatars } from "./pages/Avatars.js";
import { Agents } from "./pages/Agents.js";
import { Icon, type IconName } from "./components/Icon.js";

type Page = "providers" | "knowledge" | "avatars" | "agents";

const NAV: Array<{ id: Page; label: string; icon: IconName; hint: string }> = [
  { id: "agents", label: "智能体", icon: "agent", hint: "配置大模型、提示词与知识库" },
  { id: "knowledge", label: "知识库", icon: "knowledge", hint: "上传文档、检索测试" },
  { id: "avatars", label: "形象管理", icon: "avatar", hint: "绿幕视频、封面与切换预览" },
  { id: "providers", label: "大模型 / 语音", icon: "providers", hint: "LLM、TTS、ASR 供应商" }
];

function useTheme(): [string, () => void] {
  const [theme, setTheme] = useState<string>(() => localStorage.getItem("dhs-theme") ?? "light");
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("dhs-theme", theme);
  }, [theme]);
  return [theme, () => setTheme((t) => (t === "dark" ? "light" : "dark"))];
}

export function App() {
  const [user, setUser] = useState<any>(undefined);
  const [page, setPage] = useState<Page>("agents");
  const [theme, toggleTheme] = useTheme();
  useEffect(() => {
    api.get("/api/me").then((r) => setUser(r.user)).catch(() => setUser(null));
  }, []);

  if (user === undefined) return <div className="login-wrap"><div className="muted">加载中…</div></div>;
  if (!user) return <Login onLogin={setUser} theme={theme} onToggleTheme={toggleTheme} />;

  const current = NAV.find((n) => n.id === page)!;
  return (
    <div className="app">
      <nav className="side">
        <div className="side-brand">
          <div className="side-logo">D</div>
          <h1>
            Digital Human Studio
            <small>自托管数字人平台</small>
          </h1>
        </div>
        <div className="side-label">工作台</div>
        {NAV.slice(0, 1).map((n) => (
          <a key={n.id} className={`nav ${page === n.id ? "active" : ""}`} onClick={() => setPage(n.id)}>
            <Icon name={n.icon} />
            <span>{n.label}</span>
          </a>
        ))}
        <div className="side-label">资产与配置</div>
        {NAV.slice(1).map((n) => (
          <a key={n.id} className={`nav ${page === n.id ? "active" : ""}`} onClick={() => setPage(n.id)}>
            <Icon name={n.icon} />
            <span>{n.label}</span>
          </a>
        ))}
        <div className="spacer" />
        <div className="side-foot">
          <a className="nav logout" onClick={async () => { await api.post("/api/auth/logout"); location.reload(); }}>
            <Icon name="logout" />
            <span>退出登录 · {user.username}</span>
          </a>
        </div>
      </nav>
      <main className="main">
        <div className="page">
          <div className="page-head">
            <div>
              <h2>{current.label}</h2>
              <p>{current.hint}</p>
            </div>
            <button className="theme-toggle" title="切换深浅色" onClick={toggleTheme}>
              <Icon name={theme === "dark" ? "sun" : "moon"} />
            </button>
          </div>
          {page === "providers" && <Providers />}
          {page === "knowledge" && <Knowledge />}
          {page === "avatars" && <Avatars />}
          {page === "agents" && <Agents />}
        </div>
      </main>
    </div>
  );
}

function Login({ onLogin, theme, onToggleTheme }: { onLogin: (u: any) => void; theme: string; onToggleTheme: () => void }) {
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const submit = async () => {
    try {
      const r = await api.post("/api/auth/login", { username, password });
      onLogin(r.user);
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <div className="login-wrap">
      <div className="login card">
        <div className="login-brand">
          <div className="side-logo">D</div>
          <div>
            <h2>Digital Human Studio</h2>
            <p className="sub">登录到管理后台</p>
          </div>
          <button className="theme-toggle" title="切换深浅色" onClick={onToggleTheme}>
            <Icon name={theme === "dark" ? "sun" : "moon"} />
          </button>
        </div>
        <div className="field"><label>用户名</label><input value={username} onChange={(e) => setUsername(e.target.value)} /></div>
        <div className="field"><label>密码</label><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} /></div>
        {err && <div className="err" style={{ marginBottom: 8 }}>{err}</div>}
        <button className="btn" onClick={submit}>登录</button>
        <p className="muted">首次启动默认账号见服务端日志；请尽快修改密码。</p>
      </div>
    </div>
  );
}
