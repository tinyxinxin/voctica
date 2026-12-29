import React, { useEffect, useState } from "react";
import { api } from "../api.js";
import { Icon } from "../components/Icon.js";
import { Modal } from "../components/Modal.js";
import { useI18n } from "../i18n.js";
import { Select } from "../components/Select.js";

interface LlmItem { id: string; name: string; baseUrl: string; apiKey: string; hasApiKey: boolean; defaultModel?: string }
interface VoiceItem { id: string; name: string; kind: string; vendor: string; baseUrl?: string; credential?: string; hasCredential?: boolean; defaultVoice?: string; defaultModel?: string }

export function Providers() {
  const { t } = useI18n();
  const [tab, setTab] = useState<"llm" | "tts" | "asr">("llm");
  return (
    <div>
      <div className="tabs">
        <button className={tab === "llm" ? "active" : ""} onClick={() => setTab("llm")}>{t("providers.tab.llm")}</button>
        <button className={tab === "tts" ? "active" : ""} onClick={() => setTab("tts")}>{t("providers.tab.tts")}</button>
        <button className={tab === "asr" ? "active" : ""} onClick={() => setTab("asr")}>{t("providers.tab.asr")}</button>
      </div>
      {tab === "llm" ? <LlmPanel /> : <VoicePanel kind={tab} />}
    </div>
  );
}

function Msg({ text, kind }: { text: string; kind?: "ok" | "err" }) {
  if (!text) return null;
  return (
    <div className={`alert ${kind === "err" ? "err" : "ok"}`} style={{ marginTop: 12 }}>
      <Icon name={kind === "err" ? "alert" : "checkCircle"} size={15} />
      <span>{text}</span>
    </div>
  );
}

function SecretInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="secret-field">
      <input type={show ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
      <button type="button" className="btn ghost icon" title={show ? "Hide" : "Show"} onClick={() => setShow((s) => !s)}>
        <Icon name={show ? "eyeOff" : "eye"} size={15} />
      </button>
    </div>
  );
}

function Confirm({ title, message, confirmLabel, onConfirm, onCancel }: { title: string; message: string; confirmLabel: string; onConfirm: () => void; onCancel: () => void }) {
  const { t } = useI18n();
  return (
    <Modal
      title={title}
      onClose={onCancel}
      footer={
        <>
          <button className="btn ghost" onClick={onCancel}>{t("common.cancel")}</button>
          <button className="btn danger" onClick={onConfirm}>{confirmLabel}</button>
        </>
      }
    >
      <p className="muted" style={{ fontSize: 14, margin: "4px 0 12px" }}>{message}</p>
    </Modal>
  );
}

function LlmPanel() {
  const { t } = useI18n();
  const [items, setItems] = useState<LlmItem[]>([]);
  const [presets, setPresets] = useState<any[]>([]);
  const [editing, setEditing] = useState<any | null>(null);
  const [msg, setMsg] = useState({ text: "", kind: "ok" as "ok" | "err" });
  const [models, setModels] = useState<Record<string, string[]>>({});
  const [toDelete, setToDelete] = useState<LlmItem | null>(null);

  const load = () => api.get("/api/llm-providers").then((r) => setItems(r.items));
  useEffect(() => { load(); api.get("/api/llm-providers/presets").then((r) => setPresets(r.presets)); }, []);

  const blank = () => ({ name: "", baseUrl: "", apiKey: "", defaultModel: "", isEdit: false });

  const save = async () => {
    try {
      if (!editing.name || !editing.baseUrl) throw new Error("Name and Base URL are required");
      if (editing.isEdit) {
        const payload: any = { name: editing.name, baseUrl: editing.baseUrl, defaultModel: editing.defaultModel };
        if (editing.apiKey) payload.apiKey = editing.apiKey;
        await api.put(`/api/llm-providers/${editing.id}`, payload);
      } else {
        await api.post("/api/llm-providers", editing);
      }
      setEditing(null);
      setMsg({ text: t("agents.saved"), kind: "ok" });
      load();
    } catch (e) { setMsg({ text: (e as Error).message, kind: "err" }); }
  };
  const test = async (id: string) => {
    setMsg({ text: t("providers.test.testing"), kind: "ok" });
    const r = await api.post(`/api/llm-providers/${id}/test`);
    setMsg({ text: r.ok ? t("providers.test.ok", { ms: r.latencyMs ?? 0, count: r.models?.length ?? 0 }) : t("providers.test.fail", { error: r.error }), kind: r.ok ? "ok" : "err" });
    if (r.models?.length) setModels({ ...models, [id]: r.models });
  };
  const fetchModels = async (id: string) => {
    const r = await api.get(`/api/llm-providers/${id}/models`);
    if (!r.models?.length) setMsg({ text: t("providers.models.none"), kind: "err" });
    setModels({ ...models, [id]: r.models ?? [] });
  };
  const doDelete = async () => {
    if (!toDelete) return;
    try { await api.del(`/api/llm-providers/${toDelete.id}`); setToDelete(null); load(); }
    catch (e) { setToDelete(null); setMsg({ text: (e as Error).message, kind: "err" }); }
  };

  return (
    <div>
      <div className="card">
        <div className="card-head">
          <div className="card-title">
            <span className="icon-badge"><Icon name="sparkles" size={16} /></span>
            <div><h3>{t("providers.llm.title")}</h3><div className="card-sub">{t("providers.llm.subtitle")}</div></div>
          </div>
          <button className="btn primary" onClick={() => { setEditing(blank()); setMsg({ text: "", kind: "ok" }); }}>
            <Icon name="plus" size={16} /> {t("providers.llm.new")}
          </button>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>{t("providers.col.name")}</th><th>{t("providers.col.baseUrl")}</th><th>{t("providers.col.apiKey")}</th><th>{t("providers.col.model")}</th><th style={{ width: 210 }}>{t("providers.col.ops")}</th></tr></thead>
            <tbody>
              {items.length === 0 && (
                <tr><td colSpan={5}><div className="empty"><div className="empty-icon"><Icon name="providers" size={22} /></div>{t("providers.llm.empty")}</div></td></tr>
              )}
              {items.map((p) => (
                <tr key={p.id}>
                  <td><strong>{p.name}</strong></td>
                  <td className="muted">{p.baseUrl}</td>
                  <td>{p.hasApiKey ? <code>{p.apiKey}</code> : <span className="muted">{t("common.notSet")}</span>}</td>
                  <td>{p.defaultModel ?? <span className="muted">—</span>}</td>
                  <td className="actions">
                    <button className="btn ghost small" onClick={() => { setEditing({ ...p, apiKey: "", isEdit: true, id: p.id }); setMsg({ text: "", kind: "ok" }); }}><Icon name="edit" size={13} /> {t("common.edit")}</button>
                    <button className="btn ghost small" onClick={() => test(p.id)}>{t("common.test")}</button>
                    <button className="btn ghost small" onClick={() => fetchModels(p.id)}>{t("providers.models.btn")}</button>
                    <button className="btn danger-ghost small" onClick={() => setToDelete(p)}><Icon name="trash" size={13} /></button>
                    {models[p.id]?.length ? <div className="muted" style={{ marginTop: 6 }}>{models[p.id].slice(0, 8).join(", ")}{models[p.id].length > 8 ? " …" : ""}</div> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Msg {...msg} />
      </div>

      {editing && (
        <Modal
          title={editing.isEdit ? t("providers.llm.editTitle") : t("providers.llm.newTitle")}
          subtitle={t("providers.llm.modalSubtitle")}
          onClose={() => setEditing(null)}
          footer={<><button className="btn ghost" onClick={() => setEditing(null)}>{t("common.cancel")}</button><button className="btn primary" onClick={save}>{t("common.save")}</button></>}
        >
          {!editing.isEdit && (
            <div className="chips" style={{ marginBottom: 16 }}>
              {presets.map((p) => (
                <button key={p.id} className="chip" onClick={() => setEditing({ ...editing, name: p.label, baseUrl: p.baseUrl })}>{p.label}</button>
              ))}
            </div>
          )}
          <div className="grid2">
            <div className="field"><label>{t("providers.field.name")}</label><input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} placeholder={t("providers.field.namePlaceholder")} /></div>
            <div className="field"><label>{t("providers.field.baseUrl")}</label><input value={editing.baseUrl} onChange={(e) => setEditing({ ...editing, baseUrl: e.target.value })} placeholder={t("providers.field.baseUrlPlaceholder")} /></div>
            <div className="field">
              <label>{t("providers.field.apiKey")}</label>
              <SecretInput value={editing.apiKey} onChange={(v) => setEditing({ ...editing, apiKey: v })} placeholder={editing.isEdit ? t("providers.field.apiKeyEdit") : t("providers.field.apiKeyNew")} />
            </div>
            <div className="field"><label>{t("providers.field.defaultModel")}</label><input value={editing.defaultModel} onChange={(e) => setEditing({ ...editing, defaultModel: e.target.value })} placeholder={t("providers.field.modelPlaceholder")} /></div>
          </div>
        </Modal>
      )}

      {toDelete && (
        <Confirm title={t("providers.delete.title")} message={t("providers.delete.message", { name: toDelete.name })} confirmLabel={t("common.delete")} onConfirm={doDelete} onCancel={() => setToDelete(null)} />
      )}
    </div>
  );
}

function VoicePanel({ kind }: { kind: "tts" | "asr" }) {
  const { t } = useI18n();
  const [items, setItems] = useState<VoiceItem[]>([]);
  const [presets, setPresets] = useState<any[]>([]);
  const [editing, setEditing] = useState<any | null>(null);
  const [msg, setMsg] = useState({ text: "", kind: "ok" as "ok" | "err" });
  const [voices, setVoices] = useState<Record<string, any[]>>({});
  const [toDelete, setToDelete] = useState<VoiceItem | null>(null);

  const load = () => api.get("/api/voice-providers").then((r) => setItems(r.items.filter((x: VoiceItem) => x.kind === kind)));
  useEffect(() => { load(); api.get("/api/voice-providers/presets").then((r) => setPresets(r[kind])); }, [kind]);

  const blank = () => ({ name: "", vendor: "", baseUrl: "", credential: "", defaultVoice: "", defaultModel: "", isEdit: false });

  const save = async () => {
    try {
      if (!editing.name || !editing.vendor) throw new Error("Name and vendor are required");
      if (editing.isEdit) {
        const payload: any = { name: editing.name, vendor: editing.vendor, baseUrl: editing.baseUrl, defaultVoice: editing.defaultVoice, defaultModel: editing.defaultModel };
        if (editing.credential) payload.credential = editing.credential;
        await api.put(`/api/voice-providers/${editing.id}`, payload);
      } else {
        await api.post("/api/voice-providers", { ...editing, kind });
      }
      setEditing(null);
      setMsg({ text: t("agents.saved"), kind: "ok" });
      load();
    } catch (e) { setMsg({ text: (e as Error).message, kind: "err" }); }
  };
  const test = async (id: string) => {
    const r = await api.post(`/api/voice-providers/${id}/test`);
    setMsg({ text: r.ok ? `OK${r.latencyMs ? ` (${r.latencyMs}ms)` : ""}` : `Error: ${r.error}`, kind: r.ok ? "ok" : "err" });
  };
  const loadVoices = async (id: string) => {
    const r = await api.get(`/api/voice-providers/${id}/voices`);
    setVoices({ ...voices, [id]: r.items ?? [] });
  };
  const doDelete = async () => {
    if (!toDelete) return;
    try { await api.del(`/api/voice-providers/${toDelete.id}`); setToDelete(null); load(); }
    catch (e) { setToDelete(null); setMsg({ text: (e as Error).message, kind: "err" }); }
  };
  const kindName = kind === "tts" ? "TTS" : "ASR";
  const title = kind === "tts" ? t("providers.voice.tts.title") : t("providers.voice.asr.title");
  const addLabel = kind === "tts" ? t("providers.voice.addTts") : t("providers.voice.addAsr");

  return (
    <div>
      <div className="card">
        <div className="card-head">
          <div className="card-title">
            <span className="icon-badge"><Icon name={kind === "tts" ? "speaker" : "mic"} size={16} /></span>
            <div><h3>{title}</h3><div className="card-sub">{t("providers.voice.subtitle")}</div></div>
          </div>
          <button className="btn primary" onClick={() => { setEditing(blank()); setMsg({ text: "", kind: "ok" }); }}>
            <Icon name="plus" size={16} /> {addLabel}
          </button>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>{t("providers.col.name")}</th><th>{t("providers.voice.colKind")}</th><th>{t("providers.col.baseUrl")}</th><th>{t("providers.voice.colCredential")}</th><th>{kind === "tts" ? t("providers.voice.colDefaultTts") : t("providers.voice.colDefaultAsr")}</th><th style={{ width: 230 }}>{t("providers.col.ops")}</th></tr></thead>
            <tbody>
              {items.length === 0 && (
                <tr><td colSpan={6}><div className="empty"><div className="empty-icon"><Icon name={kind === "tts" ? "speaker" : "mic"} size={22} /></div>{kind === "tts" ? t("providers.voice.emptyTts") : t("providers.voice.emptyAsr")}</div></td></tr>
              )}
              {items.map((p) => (
                <tr key={p.id}>
                  <td><strong>{p.name}</strong></td>
                  <td><span className="tag brand">{p.vendor}</span></td>
                  <td className="muted">{p.baseUrl || "—"}</td>
                  <td>{p.hasCredential ? <code>{p.credential}</code> : <span className="muted">{t("common.notSet")}</span>}</td>
                  <td>{p.defaultVoice ?? p.defaultModel ?? <span className="muted">—</span>}</td>
                  <td className="actions">
                    <button className="btn ghost small" onClick={() => { setEditing({ ...p, credential: "", isEdit: true, id: p.id }); setMsg({ text: "", kind: "ok" }); }}><Icon name="edit" size={13} /> {t("common.edit")}</button>
                    <button className="btn ghost small" onClick={() => test(p.id)}>{t("common.test")}</button>
                    {kind === "tts" && <button className="btn ghost small" onClick={() => loadVoices(p.id)}>{t("providers.voice.voicesBtn")}</button>}
                    <button className="btn danger-ghost small" onClick={() => setToDelete(p)}><Icon name="trash" size={13} /></button>
                    {voices[p.id]?.length ? <div className="muted" style={{ marginTop: 6 }}>{voices[p.id].map((v) => v.id).join(", ")}</div> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Msg {...msg} />
      </div>

      {editing && (
        <Modal
          title={(editing.isEdit ? t("providers.voice.editTitle") : t("providers.voice.newTitle")).replace("{kind}", kindName)}
          onClose={() => setEditing(null)}
          footer={<><button className="btn ghost" onClick={() => setEditing(null)}>{t("common.cancel")}</button><button className="btn primary" onClick={save}>{t("common.save")}</button></>}
        >
          {!editing.isEdit && (
            <div className="chips" style={{ marginBottom: 16 }}>
              {presets.map((p) => (
                <button key={p.id} className="chip" onClick={() => setEditing({ ...editing, name: p.label, vendor: p.vendor, baseUrl: p.baseUrl })}>{p.label}</button>
              ))}
            </div>
          )}
          <div className="grid2">
            <div className="field"><label>{t("providers.field.name")}</label><input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} /></div>
            <div className="field">
              <label>{t("providers.field.vendor")}</label>
              <Select
                value={editing.vendor || null}
                onChange={(v) => setEditing({ ...editing, vendor: v ?? "" })}
                placeholder={t("common.pleaseSelect")}
                nullable
                emptyOptionLabel={t("common.pleaseSelect")}
                options={(kind === "tts" ? ["openai", "edge", "browser", "local-http"] : ["openai", "browser", "local-http"]).map((v) => ({ value: v, label: v }))}
              />
            </div>
            <div className="field"><label>{t("providers.field.baseUrl")}</label><input value={editing.baseUrl} onChange={(e) => setEditing({ ...editing, baseUrl: e.target.value })} /></div>
            <div className="field">
              <label>{t("providers.field.credential")}</label>
              <SecretInput value={editing.credential} onChange={(v) => setEditing({ ...editing, credential: v })} placeholder={editing.isEdit ? t("providers.field.apiKeyEdit") : t("providers.field.credentialNew")} />
            </div>
            <div className="field" style={{ gridColumn: "1 / -1" }}>
              <label>{kind === "tts" ? t("providers.field.defaultVoice") : t("providers.field.defaultModel")}</label>
              <input value={kind === "tts" ? editing.defaultVoice : editing.defaultModel} onChange={(e) => setEditing({ ...editing, defaultVoice: e.target.value, defaultModel: e.target.value })} placeholder={kind === "tts" ? t("providers.field.voicePlaceholder") : t("providers.field.whisperPlaceholder")} />
            </div>
          </div>
        </Modal>
      )}

      {toDelete && (
        <Confirm title={t("providers.delete.voiceTitle").replace("{kind}", kindName)} message={t("providers.delete.voiceMessage", { name: toDelete.name })} confirmLabel={t("common.delete")} onConfirm={doDelete} onCancel={() => setToDelete(null)} />
      )}
    </div>
  );
}
