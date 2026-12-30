import React, { useEffect, useState } from "react";
import { api } from "./api.js";
import { Providers } from "./pages/Providers.js";
import { Knowledge } from "./pages/Knowledge.js";
import { KnowledgeDetail } from "./pages/KnowledgeDetail.js";
import { Avatars } from "./pages/Avatars.js";
import { AvatarDetail } from "./pages/AvatarDetail.js";
import { Agents } from "./pages/Agents.js";
import { AgentDetail } from "./pages/AgentDetail.js";
import { useHashRoute } from "./router.js";
import { Icon, type IconName } from "./components/Icon.js";
import { LogoMark } from "./components/Logo.js";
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
  const [theme, toggleTheme] = useTheme();
  const { t } = useI18n();
  const { route, navigate, back } = useHashRoute();

  useEffect(() => {
    api.get("/api/me").then((r) => setUser(r.user)).catch(() => setUser(null));
  }, []);

  if (user === undefined) {
    return <div className="login-wrap"><div className="login-main"><div className="muted">{t("loading")}</div></div></div>;
  }
  if (!user) return <Login onLogin={setUser} />;

  const page = route.section;
  const current = NAV.find((n) => n.id === page)!;
  const initial = (user.username || "U").slice(0, 1).toUpperCase();
  const detail = route.id;

  const open = (section: Page, id: string) => navigate(`${section}/${id}`);
  const goList = () => navigate(page);

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-brand">
          <LogoMark size={30} />
          <span className="topbar-title">Voctica</span>
          <span className="topbar-divider" />
          <span className="muted">{t("app.subtitle")}</span>
        </div>
        <div className="topbar-spacer" />
        <div className="topbar-tools">
          <LangSwitch />
          <button className="icon-button" title={t("theme.toggle")} onClick={toggleTheme}>
            <Icon name={theme === "dark" ? "sun" : "moon"} size={17} />
          </button>
          <button className="user-chip" title={t("nav.signout", { user: user.username })} onClick={async () => { await api.post("/api/auth/logout"); location.reload(); }}>
            <span className="user-avatar">{initial}</span>
            <span>{user.username}</span>
            <Icon name="logout" size={14} />
          </button>
        </div>
      </header>
      <div className="body-row">
        <nav className="side">
          <div className="side-label">{t("nav.workspace")}</div>
          {NAV.map((n) => (
            <a key={n.id} className={`nav ${page === n.id ? "active" : ""}`} onClick={() => navigate(n.id)}>
              <Icon name={n.icon} size={18} />
              <span>{t(n.labelKey)}</span>
            </a>
          ))}
        </nav>
        <main className="main">
          <div className="page-view">
            <div className="page-head">
              <div>
                <h2>{t(current.labelKey)}</h2>
                <p>{t(current.hintKey)}</p>
              </div>
            </div>
            <div className="page-body">
              {page === "providers" && <Providers />}
              {page === "knowledge" && (detail ? <KnowledgeDetail id={detail} onBack={goList} /> : <Knowledge onOpen={(id) => open("knowledge", id)} />)}
              {page === "avatars" && (detail ? <AvatarDetail id={detail} onBack={goList} /> : <Avatars onOpen={(id) => open("avatars", id)} />)}
              {page === "agents" && (detail ? <AgentDetail id={detail} onBack={goList} /> : <Agents onOpen={(id) => open("agents", id)} />)}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

function Login({ onLogin }: { onLogin: (u: any) => void }) {
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [theme] = useTheme();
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
      <div className="login-topbar">
        <div className="brand-cluster">
          <LogoMark size={34} />
          <span className="logo-word" style={{ color: "var(--text)", fontSize: 20 }}>Voctica</span>
          <span className="topbar-divider" />
          <span style={{ color: "var(--mk-N600)", fontSize: 16 }}>{t("login.heroTagline")}</span>
        </div>
        <div className="row">
          <LangSwitch />
        </div>
      </div>
      <div className="login-main">
        <div className="login-decoration">
          <h1>
            {t("login.heroTitle1")}
            <br />
            {t("login.heroTitle2Prefix")}
            <em>{t("login.heroTitle2Em")}</em>
          </h1>
          <p className="lead">{t("login.heroLead")}</p>
          <div className="login-points">
            <div className="login-point"><Icon name="sparkles" size={16} /> {t("login.point.hologram")}</div>
            <div className="login-point"><Icon name="speaker" size={16} /> {t("login.point.voice")}</div>
            <div className="login-point"><Icon name="knowledge" size={16} /> {t("login.point.rag")}</div>
            <div className="login-point"><Icon name="link" size={16} /> {t("login.point.embed")}</div>
          </div>
          <LoginArt />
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

/** Flat illustration: an avatar card with a waveform — MaxKB-style clean art. */
function LoginArt() {
  return (
    <svg className="login-art" viewBox="0 0 420 210" fill="none" aria-hidden="true">
      <rect x="0" y="0" width="420" height="210" rx="14" fill="rgb(var(--mk-primary-rgb) / 6%)" />
      <rect x="18" y="20" width="150" height="170" rx="12" fill="#fff" stroke="var(--mk-N300)" />
      <circle cx="93" cy="82" r="30" fill="var(--mk-primary-light)" />
      <circle cx="93" cy="76" r="13" fill="var(--mk-primary)" opacity="0.85" />
      <path d="M66 112c7-12 16-18 27-18s20 6 27 18" stroke="var(--mk-primary)" strokeWidth="8" strokeLinecap="round" opacity="0.5" />
      <rect x="92" y="150" width="2" height="26" rx="1" fill="var(--mk-primary)" />
      <rect x="82" y="157" width="2" height="12" rx="1" fill="var(--mk-primary)" opacity="0.6" />
      <rect x="102" y="154" width="2" height="18" rx="1" fill="var(--mk-primary)" opacity="0.6" />

      <rect x="196" y="42" width="206" height="44" rx="10" fill="#fff" stroke="var(--mk-N300)" />
      <rect x="210" y="58" width="110" height="6" rx="3" fill="var(--mk-N300)" />
      <rect x="210" y="68" width="74" height="5" rx="2.5" fill="var(--mk-N200)" />

      <rect x="196" y="98" width="206" height="44" rx="10" fill="#fff" stroke="var(--mk-N300)" />
      <rect x="210" y="114" width="42" height="5" rx="2.5" fill="var(--mk-N300)" />
      <g>
        <rect x="262" y="111" width="3" height="16" rx="1.5" fill="var(--mk-primary)" />
        <rect x="271" y="107" width="3" height="24" rx="1.5" fill="var(--mk-primary)" opacity="0.8" />
        <rect x="280" y="103" width="3" height="32" rx="1.5" fill="var(--mk-primary)" />
        <rect x="289" y="108" width="3" height="22" rx="1.5" fill="var(--mk-primary)" opacity="0.8" />
        <rect x="298" y="104" width="3" height="30" rx="1.5" fill="var(--mk-primary)" />
        <rect x="307" y="110" width="3" height="18" rx="1.5" fill="var(--mk-primary)" opacity="0.8" />
        <rect x="316" y="114" width="3" height="10" rx="1.5" fill="var(--mk-primary)" />
        <rect x="325" y="108" width="3" height="22" rx="1.5" fill="var(--mk-primary)" opacity="0.6" />
        <rect x="334" y="112" width="3" height="14" rx="1.5" fill="var(--mk-primary)" opacity="0.4" />
        <rect x="343" y="116" width="3" height="6" rx="1.5" fill="var(--mk-primary)" opacity="0.3" />
      </g>

      <rect x="196" y="154" width="150" height="36" rx="10" fill="rgb(var(--mk-primary-rgb) / 12%)" />
      <circle cx="220" cy="172" r="8" fill="var(--mk-primary)" />
      <rect x="236" y="167" width="98" height="4" rx="2" fill="var(--mk-primary)" opacity="0.5" />
      <rect x="236" y="176" width="66" height="4" rx="2" fill="var(--mk-primary)" opacity="0.3" />
      <rect x="356" y="158" width="46" height="28" rx="8" fill="#fff" stroke="var(--mk-N300)" />
      <rect x="366" y="167" width="4" height="10" rx="2" fill="var(--mk-primary)" />
      <rect x="375" y="164" width="4" height="16" rx="2" fill="var(--mk-primary)" />
      <rect x="384" y="168" width="4" height="8" rx="2" fill="var(--mk-primary)" />
    </svg>
  );
}

export function App() {
  return (
    <I18nProvider>
      <Shell />
    </I18nProvider>
  );
}
