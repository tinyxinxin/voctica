import React, { useEffect, useState } from "react";
import { api } from "../api.js";
import { Icon } from "../components/Icon.js";
import { useI18n } from "../i18n.js";
import { Select } from "../components/Select.js";

export function Agents() {
  const { t, locale } = useI18n();
  const [items, setItems] = useState<any[]>([]);
  const [llms, setLlms] = useState<any[]>([]);
  const [voices, setVoices] = useState<any[]>([]);
  const [avatars, setAvatars] = useState<any[]>([]);
  const [kbs, setKbs] = useState<any[]>([]);
  const [selected, setSelected] = useState<any | null>(null);
  const [msg, setMsg] = useState({ text: "", kind: "ok" as "ok" | "err" });
  const [embedKey, setEmbedKey] = useState("");
  const [testText, setTestText] = useState("");
  const [testOut, setTestOut] = useState("");
  const [testing, setTesting] = useState(false);
  const [copied, setCopied] = useState(false);

  const load = () => api.get("/api/agents").then((r) => setItems(r.items));
  useEffect(() => {
    load();
    api.get("/api/llm-providers").then((r) => setLlms(r.items));
    api.get("/api/voice-providers").then((r) => setVoices(r.items));
    api.get("/api/avatars").then((r) => setAvatars(r.items));
    api.get("/api/knowledge-bases").then((r) => setKbs(r.items));
  }, []);

  useEffect(() => { setTestText(t("agents.testDefault")); }, [locale]);

  const pick = (a: any) => {
    setSelected({ ...a, kbIds: a.kbIds ?? [] });
    setEmbedKey(""); setTestOut(""); setMsg({ text: "", kind: "ok" }); setCopied(false);
  };

  const create = async () => {
    const r = await api.post("/api/agents", { name: t("agents.newName", { n: items.length + 1 }) });
    await load();
    const list = await api.get("/api/agents");
    const it = list.items.find((x: any) => x.id === r.id);
    if (it) pick(it);
  };

  const save = async (publish = false) => {
    try {
      await api.put(`/api/agents/${selected.id}`, selected);
      if (publish) await api.post(`/api/agents/${selected.id}/publish`);
      setMsg({ text: publish ? t("agents.savedPublished") : t("agents.saved"), kind: "ok" });
      await load();
      const list = await api.get("/api/agents");
      const it = list.items.find((x: any) => x.id === selected.id);
      if (it) setSelected({ ...it, kbIds: it.kbIds ?? [] });
    } catch (e) { setMsg({ text: (e as Error).message, kind: "err" }); }
  };

  const makeKey = async () => {
    try {
      const r = await api.post(`/api/agents/${selected.id}/keys`, {});
      setEmbedKey(r.key);
      setMsg({ text: t("agents.keyGenerated"), kind: "ok" });
    } catch (e) { setMsg({ text: (e as Error).message, kind: "err" }); }
  };

  const testChat = async () => {
    setTesting(true);
    setTestOut("…");
    try {
      const r = await api.post(`/api/agents/${selected.id}/test-chat`, { text: testText });
      if (r.error) setTestOut(t("agents.testError", { error: r.error }));
      else {
        const cites = (r.citations ?? []).map((c: any) => c.docName).join(", ") || t("agents.citationsNone");
        setTestOut(`${r.text}\n\n${t("agents.testResult", { ms: r.tookMs, citations: cites })}`);
      }
    } catch (e) { setTestOut((e as Error).message); }
    setTesting(false);
  };

  const ttsList = voices.filter((v) => v.kind === "tts");
  const asrList = voices.filter((v) => v.kind === "asr");
  const embedCode = `<script src="${location.origin}/sdk/voctica.iife.js"></script>\n<script>\n  const dh = new Voctica.Voctica({\n    agentKey: "${embedKey || "voc_..."}",\n    baseUrl: "${location.origin}"\n  });\n  dh.start();\n</script>`;
  const copyEmbed = async () => { try { await navigator.clipboard.writeText(embedCode); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch {} };

  return (
    <div>
      <div className="list-head">
        <div>
          <h4>{t("agents.listTitle")}</h4>
          <p className="list-sub">{t("agents.listSubtitle")}</p>
        </div>
        <div className="list-head-actions">
          <button className="btn primary" onClick={create}><Icon name="plus" size={16} /> {t("agents.new")}</button>
        </div>
      </div>
      {items.length === 0 ? (
        <div className="empty">
          <div className="empty-icon"><Icon name="agent" size={22} /></div>
          {t("agents.empty")}
          <button className="btn primary small" onClick={create}><Icon name="plus" size={14} /> {t("agents.new")}</button>
        </div>
      ) : (
        <div className="entity-grid">
          {items.map((a) => {
            const llm = llms.find((l) => l.id === a.llmProviderId);
            const avatar = avatars.find((x) => x.id === a.avatarId);
            const kbCount = (a.kbIds ?? []).length;
            return (
              <div key={a.id} className={`entity-card ${selected?.id === a.id ? "is-selected" : ""}`} onClick={() => pick(a)}>
                <div className="entity-card-head">
                  <div className="entity-card-icon"><Icon name="agent" size={18} /></div>
                  <div className="entity-card-title">
                    <div className="name" title={a.name}>{a.name}</div>
                    <div className="sub" title={llm ? llm.name : t("agents.noModel")}>{llm ? llm.name : t("agents.noModel")}</div>
                  </div>
                  <span className={`tag ${a.status === "published" ? "ok" : ""}`}><span className="dot" />{a.status === "published" ? t("agents.statusPublished") : t("agents.statusDraft")}</span>
                </div>
                <div className="entity-card-desc">{a.systemPrompt || a.description || t("agents.noPrompt")}</div>
                <div className="entity-card-meta">
                  <span className="meta-pill"><Icon name="knowledge" size={12} /> {t("agents.metaKbs", { n: kbCount })}</span>
                  <span className="meta-pill"><Icon name="avatar" size={12} /> {avatar ? avatar.name : t("agents.metaNoAvatar")}</span>
                  {a.updatedAt ? <span className="meta-pill">{new Date(a.updatedAt).toLocaleDateString(locale)}</span> : null}
                </div>
                <div className="entity-card-actions hover-actions">
                  <button className="btn soft small" onClick={(e) => { e.stopPropagation(); pick(a); }}><Icon name="edit" size={13} /> {t("common.edit")}</button>
                  <span className="grow" />
                  <button className="btn danger-ghost small" title={t("common.delete")} onClick={async (e) => { e.stopPropagation(); await api.del(`/api/agents/${a.id}`); if (selected?.id === a.id) setSelected(null); load(); }}><Icon name="trash" size={13} /></button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {selected && (
        <>
          <div className="card">
            <div className="card-head">
              <div className="card-title">
                <span className="icon-badge"><Icon name="agent" size={16} /></span>
                <div>
                  <h3>{selected.name}</h3>
                  <div className="card-sub">
                    <span className={`tag ${selected.status === "published" ? "ok" : ""}`} style={{ marginRight: 6 }}><span className="dot" />{selected.status === "published" ? t("agents.statusPublished") : t("agents.statusDraft")}</span>
                    {selected.updatedAt ? t("agents.updatedAt", { date: new Date(selected.updatedAt).toLocaleString(locale) }) : ""}
                  </div>
                </div>
              </div>
              <div className="row">
                <button className="btn ghost small" onClick={makeKey}><Icon name="key" size={14} /> {t("agents.genKey")}</button>
                <button className="btn ghost small" onClick={() => save(false)}><Icon name="check" size={14} /> {t("agents.save")}</button>
                <button className="btn primary small" onClick={() => save(true)}><Icon name="sparkles" size={14} /> {t("agents.savePublish")}</button>
              </div>
            </div>
            {msg.text && <div className={`alert ${msg.kind}`}><Icon name={msg.kind === "ok" ? "checkCircle" : "alert"} size={15} /><span>{msg.text}</span></div>}
            <div className="grid2">
              <div className="field"><label>{t("agents.field.name")}</label><input value={selected.name ?? ""} onChange={(e) => setSelected({ ...selected, name: e.target.value })} /></div>
              <div className="field"><label>{t("agents.field.llm")}</label>
                <Select
                  value={selected.llmProviderId ?? null}
                  onChange={(v) => setSelected({ ...selected, llmProviderId: v || null })}
                  placeholder={t("common.pleaseSelect")}
                  nullable
                  emptyOptionLabel={t("common.pleaseSelect")}
                  options={llms.map((l) => ({ value: l.id, label: l.name }))}
                />
              </div>
              <div className="field"><label>{t("agents.field.model")}</label><input value={selected.model ?? ""} onChange={(e) => setSelected({ ...selected, model: e.target.value })} placeholder={t("agents.field.modelPlaceholder")} /></div>
              <div className="field"><label>{t("agents.field.temperature")}</label><input type="number" step="0.1" value={selected.temperature ?? 0.3} onChange={(e) => setSelected({ ...selected, temperature: Number(e.target.value) })} /></div>
              <div className="field" style={{ gridColumn: "1 / -1" }}><label>{t("agents.field.systemPrompt")}</label><textarea value={selected.systemPrompt ?? ""} onChange={(e) => setSelected({ ...selected, systemPrompt: e.target.value })} placeholder={t("agents.field.systemPromptPlaceholder")} /></div>
              <div className="field"><label>{t("agents.field.knowledge")}</label>
                <Select
                  multiple
                  value={selected.kbIds ?? []}
                  onChange={(v) => setSelected({ ...selected, kbIds: v as string[] })}
                  placeholder={t("agents.field.kbHint")}
                  options={kbs.map((kb) => ({ value: kb.id, label: t("agents.field.kbOption", { name: kb.name, chunks: kb.chunks }) }))}
                />
                <span className="hint">{t("agents.field.kbHint")}</span>
              </div>
              <div className="field"><label>{t("agents.field.avatar")}</label>
                <Select
                  value={selected.avatarId ?? null}
                  onChange={(v) => setSelected({ ...selected, avatarId: v || null })}
                  placeholder={t("common.none")}
                  nullable
                  emptyOptionLabel={t("common.none")}
                  options={avatars.map((a) => ({ value: a.id, label: a.name }))}
                />
              </div>
              <div className="field"><label>{t("agents.field.tts")}</label>
                <Select
                  value={selected.ttsProviderId ?? null}
                  onChange={(v) => setSelected({ ...selected, ttsProviderId: v || null })}
                  placeholder={t("agents.field.ttsNone")}
                  nullable
                  emptyOptionLabel={t("agents.field.ttsNone")}
                  options={ttsList.map((v) => ({ value: v.id, label: v.name }))}
                />
              </div>
              <div className="field"><label>{t("agents.field.ttsVoice")}</label><input value={selected.ttsVoice ?? ""} onChange={(e) => setSelected({ ...selected, ttsVoice: e.target.value })} placeholder={t("agents.field.ttsVoicePlaceholder")} /></div>
              <div className="field"><label>{t("agents.field.asr")}</label>
                <Select
                  value={selected.asrProviderId ?? null}
                  onChange={(v) => setSelected({ ...selected, asrProviderId: v || null })}
                  placeholder={t("common.none")}
                  nullable
                  emptyOptionLabel={t("common.none")}
                  options={asrList.map((v) => ({ value: v.id, label: v.name }))}
                />
              </div>
              <div className="field"><label>{t("agents.field.asrLang")}</label><input value={selected.asrLanguage ?? "zh"} onChange={(e) => setSelected({ ...selected, asrLanguage: e.target.value })} /></div>
              <div className="field" style={{ gridColumn: "1 / -1" }}><label>{t("agents.field.greeting")}</label><input value={selected.greeting ?? ""} onChange={(e) => setSelected({ ...selected, greeting: e.target.value })} placeholder={t("agents.field.greetingPlaceholder")} /></div>
              <div className="field" style={{ gridColumn: "1 / -1" }}><label>{t("agents.field.fallback")}</label><input value={selected.fallbackText ?? ""} onChange={(e) => setSelected({ ...selected, fallbackText: e.target.value })} /></div>
              <div className="field"><label>{t("agents.field.topK")}</label><input type="number" value={selected.topK ?? 5} onChange={(e) => setSelected({ ...selected, topK: Number(e.target.value) })} /></div>
              <div className="field"><label>{t("agents.field.threshold")}</label><input type="number" step="0.05" value={selected.scoreThreshold ?? 0.3} onChange={(e) => setSelected({ ...selected, scoreThreshold: Number(e.target.value) })} /></div>
              <div className="field"><label>{t("agents.field.maxTurns")}</label><input type="number" value={selected.maxTurns ?? 8} onChange={(e) => setSelected({ ...selected, maxTurns: Number(e.target.value) })} /></div>
              <div className="field"><label>{t("agents.field.maxTokens")}</label><input type="number" value={selected.maxTokens ?? 800} onChange={(e) => setSelected({ ...selected, maxTokens: Number(e.target.value) })} /></div>
            </div>
          </div>

          <div className="card">
            <div className="card-head">
              <div className="card-title">
                <span className="icon-badge"><Icon name="link" size={16} /></span>
                <div><h3>{t("agents.embedTitle")}</h3><div className="card-sub">{t("agents.embedSubtitle")}</div></div>
              </div>
              <div className="row">
                <button className="btn ghost small" onClick={makeKey}><Icon name="key" size={14} /> {t("agents.genKey")}</button>
                <button className="btn ghost small" onClick={copyEmbed}><Icon name={copied ? "check" : "copy"} size={14} /> {copied ? t("agents.copied") : t("agents.copy")}</button>
              </div>
            </div>
            <pre>{embedCode}</pre>
            {embedKey && (
              <div className="alert ok" style={{ marginTop: 12 }}>
                <Icon name="checkCircle" size={15} />
                <span>{t("agents.standalone")}<code>{location.origin}/embed/{embedKey}</code></span>
              </div>
            )}
          </div>

          <div className="card">
            <div className="card-head">
              <div className="card-title">
                <span className="icon-badge"><Icon name="sparkles" size={16} /></span>
                <div><h3>{t("agents.testTitle")}</h3><div className="card-sub">{t("agents.testSubtitle")}</div></div>
              </div>
            </div>
            <div className="row" style={{ marginBottom: 12 }}>
              <input className="input" style={{ flex: 1, minWidth: 220 }} value={testText} onChange={(e) => setTestText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && testChat()} />
              <button className="btn primary" onClick={testChat} disabled={testing}>{testing ? t("agents.sending") : <><Icon name="sparkles" size={14} /> {t("agents.send")}</>}</button>
            </div>
            <pre>{testOut || t("agents.testOutputPlaceholder")}</pre>
          </div>
        </>
      )}
    </div>
  );
}
