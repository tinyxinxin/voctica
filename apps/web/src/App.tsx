import React, { useEffect, useState } from "react";
import { api } from "./api.js";
import { Providers } from "./pages/Providers.js";
import { Knowledge } from "./pages/Knowledge.js";
import { Avatars } from "./pages/Avatars.js";
import { Agents } from "./pages/Agents.js";
import { Icon, type IconName } from "./components/Icon.js";
import { LogoLockup } from "./components/Logo.js";
import { I18nProvider, LangSwitch, useI18n } from "./i18n.js";

type Page = "agents" | "knowledge" | "avatars" | "providers";

const NAV: Array<{ id: Page; labelKey: any; hintKey: any; icon: IconName }> = [
  { id: "agents", labelKey: "nav.agents", hintKey: "nav.agents.hint", icon: "agent" },
  { id: "knowledge", labelKey: "nav.knowledge", hintKey: "nav.knowledge.hint", icon: "knowledge" },
  { id: "avatars", labelKey: "nav.avatars", hintKey: "nav.avatars.hint", icon: "avatar" },
  { id: "providers", labelKey: "nav.providers", hintKey: "nav.providers.hint", icon: "providers" }
];

const VERSION = "0.1.0";

function useTheme(): [string, () => void] {
  const [theme, setTheme] = useState<string>(() => localStorage.getItem("voctica-theme") ?? "light");
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("voctica-theme", theme);
  }, [theme]);
  return [theme, () => setTheme((t) => (t === "dark" ? "light" : "dark"))];
}

function Shell() {
  const [user, setUser] = useState<any>(undefined);
  const [page, setPage] = useState<Page>("agents");
  const [theme, toggleTheme] = useTheme();
  const { t } = useI18n();

  useEffect(() => {
    api.get("/api/me").then((r) => setUser(r.user)).catch(() => setUser(null));
  }, []);

  if (user === undefined) {
    return (
      <div className="login-wrap">
        <div className="login-pane" style={{ gridColumn: "1 / -1" }}>
          <div className="muted">{t("loading")}</div>
        </div>
      </div>
    );
  }
  if (!user) return <Login onLogin={setUser} />;

  const current = NAV.find((n) => n.id === page)!;
  return (
    <div className="app">
      <nav className="side">
        <div className="side-brand">
          <LogoLockup size={34} dark subtitle={t("app.subtitle")} />
        </div>
        <div className="side-label">{t("nav.workspace")}</div>
        {NAV.slice(0, 1).map((n) => (
          <a key={n.id} className={`nav ${page === n.id ? "active" : ""}`} onClick={() => setPage(n.id)}>
            <Icon name={n.icon} size={17} />
            <span>{t(n.labelKey)}</span>
          </a>
        ))}
        <div className="side-label">{t("nav.content")}</div>
        {NAV.slice(1).map((n) => (
          <a key={n.id} className={`nav ${page === n.id ? "active" : ""}`} onClick={() => setPage(n.id)}>
            <Icon name={n.icon} size={17} />
            <span>{t(n.labelKey)}</span>
          </a>
        ))}
        <div className="spacer" />
        <div className="side-foot">
          <div className="side-tools">
            <LangSwitch />
            <button className="side-theme" title={t("theme.toggle")} onClick={toggleTheme}>
              <Icon name={theme === "dark" ? "sun" : "moon"} size={15} />
            </button>
          </div>
          <a className="nav logout" onClick={async () => { await api.post("/api/auth/logout"); location.reload(); }}>
            <Icon name="logout" size={16} />
            <span>{t("nav.signout", { user: user.username })}</span>
          </a>
          <div className="side-version">Voctica v{VERSION}</div>
        </div>
      </nav>
      <main className="main">
        <div className="page">
          <div className="page-head">
            <div>
              <h2>{t(current.labelKey)}</h2>
              <p>{t(current.hintKey)}</p>
            </div>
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

function Login({ onLogin }: { onLogin: (u: any) => void }) {
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [theme, toggleTheme] = useTheme();
  const { t } = useI18n();
  const submit = async () => {
    if (busy) return;
    setErr(""); setBusy(true);
    try {
      const r = await api.post("/api/auth/login", { username, password });
      onLogin(r.user);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="login-wrap">
      <div className="login-hero">
        <div className="hero-grid" />
        <div className="hero-top">
          <LogoLockup size={40} dark subtitle={t("login.heroTagline")} />
          <h1>
            {t("login.heroTitle1")}
            <br />
            {t("login.heroTitle2Prefix")}
            <em>{t("login.heroTitle2Em")}</em>
          </h1>
          <p className="lead">{t("login.heroLead")}</p>
          <div className="hero-points">
            <div className="hero-point"><Icon name="sparkles" size={16} /> {t("login.point.hologram")}</div>
            <div className="hero-point"><Icon name="speaker" size={16} /> {t("login.point.voice")}</div>
            <div className="hero-point"><Icon name="knowledge" size={16} /> {t("login.point.rag")}</div>
            <div className="hero-point"><Icon name="link" size={16} /> {t("login.point.embed")}</div>
          </div>
        </div>
        <div className="hero-foot">{t("login.heroFoot")}</div>
      </div>
      <div className="login-pane">
        <div className="login-tools">
          <LangSwitch />
          <button className="theme-toggle" title={t("theme.toggle")} onClick={toggleTheme}>
            <Icon name={theme === "dark" ? "sun" : "moon"} size={16} />
          </button>
        </div>
        <div className="login-card">
          <h2>{t("login.welcome")}</h2>
          <p className="sub">{t("login.subtitle")}</p>
          <div className="field">
            <label>{t("login.username")}</label>
            <input value={username} autoFocus onChange={(e) => setUsername(e.target.value)} placeholder={t("login.placeholderUsername")} />
          </div>
          <div className="field">
            <label>{t("login.password")}</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t("login.placeholderPassword")} onKeyDown={(e) => e.key === "Enter" && submit()} />
          </div>
          {err && (
            <div className="alert err">
              <Icon name="alert" size={15} />
              <span>{err}</span>
            </div>
          )}
          <button className="btn primary" onClick={submit} disabled={busy}>
            {busy ? t("login.submitting") : t("login.submit")}
          </button>
          <p className="muted">{t("login.hint")}</p>
        </div>
      </div>
    </div>
  );
}

export function App() {
  return (
    <I18nProvider>
      <Shell />
    </I18nProvider>
  );
}
