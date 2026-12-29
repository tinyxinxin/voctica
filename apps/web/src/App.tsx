import React, { useEffect, useState } from "react";
import { api } from "./api.js";
import { Providers } from "./pages/Providers.js";
import { Knowledge } from "./pages/Knowledge.js";
import { Avatars } from "./pages/Avatars.js";
import { Agents } from "./pages/Agents.js";

type Page = "providers" | "knowledge" | "avatars" | "agents";

export function App() {
  const [user, setUser] = useState<any>(undefined);
  const [page, setPage] = useState<Page>("agents");
  useEffect(() => {
    api.get("/api/me").then((r) => setUser(r.user)).catch(() => setUser(null));
  }, []);

  if (user === undefined) return <div className="login">加载中…</div>;
  if (!user) return <Login onLogin={setUser} />;

  return (
    <div className="app">
      <nav className="side">
        <h1>Digital Human Studio</h1>
        <a className={page === "agents" ? "active" : ""} onClick={() => setPage("agents")}>智能体</a>
        <a className={page === "knowledge" ? "active" : ""} onClick={() => setPage("knowledge")}>知识库</a>
        <a className={page === "avatars" ? "active" : ""} onClick={() => setPage("avatars")}>形象管理</a>
        <a className={page === "providers" ? "active" : ""} onClick={() => setPage("providers")}>大模型 / 语音</a>
        <div style={{ flex: 1 }} />
        <a onClick={async () => { await api.post("/api/auth/logout"); location.reload(); }}>退出登录 ({user.username})</a>
      </nav>
      <main className="main">
        {page === "providers" && <Providers />}
        {page === "knowledge" && <Knowledge />}
        {page === "avatars" && <Avatars />}
        {page === "agents" && <Agents />}
      </main>
    </div>
  );
}

function Login({ onLogin }: { onLogin: (u: any) => void }) {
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
    <div className="login card">
      <h2>登录 Digital Human Studio</h2>
      <div className="field"><label>用户名</label><input value={username} onChange={(e) => setUsername(e.target.value)} /></div>
      <div className="field"><label>密码</label><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} /></div>
      {err && <div className="err">{err}</div>}
      <button className="btn" onClick={submit}>登录</button>
      <p className="muted" style={{ marginTop: 10 }}>首次启动默认账号见服务端日志；请尽快在设置中修改密码。</p>
    </div>
  );
}
