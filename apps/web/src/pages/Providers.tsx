import React, { useEffect, useState } from "react";
import { api } from "../api.js";
import { Icon } from "../components/Icon.js";
import { Modal } from "../components/Modal.js";
import { useI18n } from "../i18n.js";
import { Select } from "../components/Select.js";

interface LlmItem { id: string; name: string; type: "chat" | "embedding"; baseUrl: string; apiKey: string; hasApiKey: boolean; defaultModel?: string }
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
  const [filter, setFilter] = useState<"all" | "chat" | "embedding">("all");
  const [presetHint, setPresetHint] = useState("");

  const load = () => api.get("/api/llm-providers").then((r) => setItems(r.items));
  useEffect(() => { load(); api.get("/api/llm-providers/presets").then((r) => setPresets(r.presets)); }, []);

  const blank = (type: "chat" | "embedding" = "chat") => ({
    name: "", type, baseUrl: "", apiKey: "", defaultModel: "", isEdit: false
  });

  const visiblePresets = presets.filter((p) => (editing?.type === "embedding" ? p.supportsEmbedding : p.supportsChat));

  const save = async () => {
    try {
      if (!editing.name || !editing.baseUrl) throw new Error("Name and Base URL are required");
      if (editing.type === "embedding" && !editing.defaultModel) throw new Error(t("providers.err.embeddingModelRequired"));
      if (editing.isEdit) {
        const payload: any = { name: editing.name, baseUrl: editing.baseUrl, defaultModel: editing.defaultModel, providerType: editing.type };
        if (editing.apiKey) payload.apiKey = editing.apiKey;
        await api.put(`/api/llm-providers/${editing.id}`, payload);
      } else {
        await api.post("/api/llm-providers", { ...editing, providerType: editing.type });
      }
      setEditing(null);
      setMsg({ text: t("agents.saved"), kind: "ok" });
      load();
    } catch (e) { setMsg({ text: (e as Error).message, kind: "err" }); }
  };
  const test = async (item: LlmItem) => {
    setMsg({ text: t("providers.test.testing"), kind: "ok" });
    const r = await api.post(`/api/llm-providers/${item.id}/test`);
    if (r.ok) {
      setMsg({ text: item.type === "embedding" ? t("providers.test.okEmbedding", { ms: r.latencyMs ?? 0, dims: r.dims ?? 0 }) : t("providers.test.ok", { ms: r.latencyMs ?? 0, count: r.models?.length ?? 0 }), kind: "ok" });
    } else {
      setMsg({ text: t("providers.test.fail", { error: r.error }), kind: "err" });
    }
    if (r.models?.length) setModels({ ...models, [item.id]: r.models });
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

  const shown = items.filter((it) => filter === "all" || it.type === filter);
  const count = (tp: string) => items.filter((it) => it.type === tp).length;

  return (
    <div>
      <div className="list-head">
        <div>
          <h4>{t("providers.llm.title")}</h4>
          <p className="list-sub">{t("providers.llm.subtitle")}</p>
        </div>
        <div className="list-head-actions">
          <div className="tabs" style={{ marginBottom: 0 }}>
            <button className={filter === "all" ? "active" : ""} onClick={() => setFilter("all")}>{t("providers.filter.all")} ({items.length})</button>
            <button className={filter === "chat" ? "active" : ""} onClick={() => setFilter("chat")}>{t("providers.filter.chat")} ({count("chat")})</button>
            <button className={filter === "embedding" ? "active" : ""} onClick={() => setFilter("embedding")}>{t("providers.filter.embedding")} ({count("embedding")})</button>
          </div>
          <button className="btn primary" onClick={() => { setEditing(blank("chat")); setPresetHint(""); setMsg({ text: "", kind: "ok" }); }}>
            <Icon name="plus" size={16} /> {t("providers.llm.new")}
          </button>
        </div>
      </div>
      {shown.length === 0 ? (
        <div className="empty"><div className="empty-icon"><Icon name="providers" size={22} /></div>{t("providers.llm.empty")}</div>
      ) : (
        <div className="entity-grid">
          {shown.map((p) => {
            const isEmb = p.type === "embedding";
            return (
              <div key={p.id} className="entity-card" style={{ cursor: "default" }} onClick={() => { setEditing({ ...p, apiKey: "", isEdit: true, id: p.id }); setPresetHint(""); setMsg({ text: "", kind: "ok" }); }}>
                <div className="entity-card-head">
                  <div className="entity-card-icon"><Icon name={isEmb ? "layers" : "sparkles"} size={18} /></div>
                  <div className="entity-card-title">
                    <div className="name" title={p.name}>{p.name}</div>
                    <div className="sub" title={p.baseUrl}>{p.baseUrl}</div>
                  </div>
                  <span className={`tag ${isEmb ? "brand" : ""}`}>{isEmb ? t("providers.type.embeddingTag") : t("providers.type.chatTag")}</span>
                </div>
                <div className="entity-card-meta">
                  <span className="meta-pill"><Icon name="agent" size={12} /> {p.defaultModel || t("common.notSet")}</span>
                  <span className="meta-pill"><Icon name="key" size={12} /> {p.hasApiKey ? p.apiKey : t("common.notSet")}</span>
                </div>
                {models[p.id]?.length ? (
                  <div className="muted">{models[p.id].slice(0, 6).join(", ")}{models[p.id].length > 6 ? " …" : ""}</div>
                ) : null}
                <div className="entity-card-actions hover-actions" onClick={(e) => e.stopPropagation()}>
                  <button className="btn ghost small" onClick={() => { setEditing({ ...p, apiKey: "", isEdit: true, id: p.id }); setPresetHint(""); setMsg({ text: "", kind: "ok" }); }}><Icon name="edit" size={13} /> {t("common.edit")}</button>
                  <button className="btn ghost small" onClick={() => test(p)}>{t("common.test")}</button>
                  <button className="btn ghost small" onClick={() => fetchModels(p.id)}>{t("providers.models.btn")}</button>
                  <span className="grow" />
                  <button className="btn danger-ghost small" title={t("common.delete")} onClick={() => setToDelete(p)}><Icon name="trash" size={13} /></button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <Msg {...msg} />

      {editing && (
        <Modal
          title={editing.isEdit ? t("providers.llm.editTitle") : t("providers.llm.newTitle")}
          subtitle={t("providers.llm.modalSubtitle")}
          wide
          onClose={() => setEditing(null)}
          footer={<><button className="btn ghost" onClick={() => setEditing(null)}>{t("common.cancel")}</button><button className="btn primary" onClick={save}>{t("common.save")}</button></>}
        >
          <div className="field">
            <label>{t("providers.type.label")}</label>
            <div className="type-options">
              <button type="button" className={`type-option ${editing.type === "chat" ? "active" : ""}`} onClick={() => setEditing({ ...editing, type: "chat" })}>
                <span className="type-radio" />
                <span><span className="type-name">{t("providers.type.chat")}</span><span className="type-desc">{t("providers.type.chatDesc")}</span></span>
              </button>
              <button type="button" className={`type-option ${editing.type === "embedding" ? "active" : ""}`} onClick={() => setEditing({ ...editing, type: "embedding" })}>
                <span className="type-radio" />
                <span><span className="type-name">{t("providers.type.embedding")}</span><span className="type-desc">{t("providers.type.embeddingDesc")}</span></span>
              </button>
            </div>
            <div className="friendly-hint">{editing.type === "embedding" ? t("providers.type.embeddingHint") : t("providers.type.chatHint")}</div>
          </div>

          {!editing.isEdit && (
            <>
              <div className="card-sub" style={{ marginBottom: 8 }}>{t("providers.preset.hint")}</div>
              <div className="chips" style={{ marginBottom: 16 }}>
                {visiblePresets.map((p) => (
                  <button key={p.id} className="chip" onClick={() => setEditing({ ...editing, name: p.label, baseUrl: p.baseUrl })}>{p.label}</button>
                ))}
              </div>
            </>
          )}

          <div className="grid2">
            <div className="field">
              <label>{t("providers.field.name")}</label>
              <input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} placeholder={t("providers.field.namePlaceholder")} />
            </div>
            <div className="field">
              <label>{t("providers.field.baseUrl")}</label>
              <input value={editing.baseUrl} onChange={(e) => setEditing({ ...editing, baseUrl: e.target.value })} placeholder={t("providers.field.baseUrlPlaceholder")} />
              <span className="hint">{t("providers.field.baseUrlHint")}</span>
            </div>
            <div className="field">
              <label>{t("providers.field.apiKey")}</label>
              <SecretInput value={editing.apiKey} onChange={(v) => setEditing({ ...editing, apiKey: v })} placeholder={editing.isEdit ? t("providers.field.apiKeyEdit") : t("providers.field.apiKeyNew")} />
              <span className="hint">{t("providers.field.apiKeyHint")}</span>
            </div>
            <div className="field">
              <label>{editing.type === "embedding" ? t("providers.field.modelForEmbedding") : t("providers.field.modelForChat")}</label>
              <input value={editing.defaultModel} onChange={(e) => setEditing({ ...editing, defaultModel: e.target.value })} placeholder={editing.type === "embedding" ? t("providers.field.modelEmbeddingPlaceholder") : t("providers.field.modelChatPlaceholder")} />
              <span className="hint">{editing.type === "embedding" ? t("providers.field.modelEmbeddingHint") : t("providers.field.modelChatHint")}</span>
            </div>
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
      <div className="list-head">
        <div>
          <h4>{title}</h4>
          <p className="list-sub">{t("providers.voice.subtitle")}</p>
        </div>
        <div className="list-head-actions">
          <button className="btn primary" onClick={() => { setEditing(blank()); setMsg({ text: "", kind: "ok" }); }}>
            <Icon name="plus" size={16} /> {addLabel}
          </button>
        </div>
      </div>
      {items.length === 0 ? (
        <div className="empty"><div className="empty-icon"><Icon name={kind === "tts" ? "speaker" : "mic"} size={22} /></div>{kind === "tts" ? t("providers.voice.emptyTts") : t("providers.voice.emptyAsr")}</div>
      ) : (
        <div className="entity-grid">
          {items.map((p) => (
            <div key={p.id} className="entity-card" style={{ cursor: "default" }} onClick={() => { setEditing({ ...p, credential: "", isEdit: true, id: p.id }); setMsg({ text: "", kind: "ok" }); }}>
              <div className="entity-card-head">
                <div className="entity-card-icon"><Icon name={kind === "tts" ? "speaker" : "mic"} size={18} /></div>
                <div className="entity-card-title">
                  <div className="name" title={p.name}>{p.name}</div>
                  <div className="sub" title={p.baseUrl}>{p.baseUrl || "—"}</div>
                </div>
                <span className="tag brand">{p.vendor}</span>
              </div>
              <div className="entity-card-meta">
                <span className="meta-pill"><Icon name="speaker" size={12} /> {p.defaultVoice ?? p.defaultModel ?? "—"}</span>
                <span className="meta-pill"><Icon name="key" size={12} /> {p.hasCredential ? p.credential : t("common.notSet")}</span>
              </div>
              {voices[p.id]?.length ? <div className="muted">{voices[p.id].map((v) => v.id).join(", ")}</div> : null}
              <div className="entity-card-actions hover-actions" onClick={(e) => e.stopPropagation()}>
                <button className="btn ghost small" onClick={() => { setEditing({ ...p, credential: "", isEdit: true, id: p.id }); setMsg({ text: "", kind: "ok" }); }}><Icon name="edit" size={13} /> {t("common.edit")}</button>
                <button className="btn ghost small" onClick={() => test(p.id)}>{t("common.test")}</button>
                {kind === "tts" && <button className="btn ghost small" onClick={() => loadVoices(p.id)}>{t("providers.voice.voicesBtn")}</button>}
                <span className="grow" />
                <button className="btn danger-ghost small" title={t("common.delete")} onClick={() => setToDelete(p)}><Icon name="trash" size={13} /></button>
              </div>
            </div>
          ))}
        </div>
      )}
      <Msg {...msg} />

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
