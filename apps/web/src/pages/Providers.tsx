import React, { useEffect, useState } from "react";
import { api } from "../api.js";

interface LlmItem { id: string; name: string; baseUrl: string; apiKey: string; hasApiKey: boolean; defaultModel?: string }
interface VoiceItem { id: string; name: string; kind: string; vendor: string; baseUrl?: string; credential?: string; hasCredential?: boolean; defaultVoice?: string; defaultModel?: string }

export function Providers() {
  const [tab, setTab] = useState<"llm" | "tts" | "asr">("llm");
  return (
    <div>
      <h2>大模型 / 语音</h2>
      <div className="tabs">
        <button className={tab === "llm" ? "active" : ""} onClick={() => setTab("llm")}>大模型</button>
        <button className={tab === "tts" ? "active" : ""} onClick={() => setTab("tts")}>语音合成 (TTS)</button>
        <button className={tab === "asr" ? "active" : ""} onClick={() => setTab("asr")}>语音识别 (ASR)</button>
      </div>
      {tab === "llm" ? <LlmPanel /> : <VoicePanel kind={tab} />}
    </div>
  );
}

function LlmPanel() {
  const [items, setItems] = useState<LlmItem[]>([]);
  const [presets, setPresets] = useState<any[]>([]);
  const [form, setForm] = useState<any>({ name: "", baseUrl: "", apiKey: "", defaultModel: "" });
  const [msg, setMsg] = useState("");
  const [models, setModels] = useState<Record<string, string[]>>({});

  const load = () => api.get("/api/llm-providers").then((r) => setItems(r.items));
  useEffect(() => { load(); api.get("/api/llm-providers/presets").then((r) => setPresets(r.presets)); }, []);

  const create = async () => {
    try {
      if (!form.name || !form.baseUrl) throw new Error("名称和 Base URL 必填");
      await api.post("/api/llm-providers", form);
      setForm({ name: "", baseUrl: "", apiKey: "", defaultModel: "" });
      setMsg("已保存，可点击「测试连接」验证");
      load();
    } catch (e) { setMsg((e as Error).message); }
  };
  const test = async (id: string) => {
    const r = await api.post(`/api/llm-providers/${id}/test`);
    setMsg(r.ok ? `连接成功（${r.latencyMs ?? 0}ms，${r.models?.length ?? 0} 个模型）` : `连接失败：${r.error}`);
    if (r.models?.length) setModels({ ...models, [id]: r.models });
  };
  const fetchModels = async (id: string) => {
    const r = await api.get(`/api/llm-providers/${id}/models`);
    setModels({ ...models, [id]: r.models ?? [] });
  };
  const applyPreset = (p: any) => setForm({ ...form, name: p.label, baseUrl: p.baseUrl });

  return (
    <div>
      <div className="card">
        <h3 className="muted">新增大模型（OpenAI 兼容，含云端与本地 Ollama/vLLM）</h3>
        <div className="row" style={{ marginBottom: 10 }}>
          {presets.map((p) => <button key={p.id} className="btn ghost small" onClick={() => applyPreset(p)}>{p.label}</button>)}
        </div>
        <div className="grid2">
          <div className="field"><label>名称</label><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div className="field"><label>Base URL</label><input value={form.baseUrl} onChange={(e) => setForm({ ...form, baseUrl: e.target.value })} placeholder="https://api.openai.com/v1" /></div>
          <div className="field"><label>API Key（可留空，本地模型通常不需要）</label><input value={form.apiKey} onChange={(e) => setForm({ ...form, apiKey: e.target.value })} type="password" /></div>
          <div className="field"><label>默认模型（可选）</label><input value={form.defaultModel} onChange={(e) => setForm({ ...form, defaultModel: e.target.value })} placeholder="gpt-4o-mini / qwen2.5:7b" /></div>
        </div>
        <button className="btn" onClick={create}>保存</button>
        {msg && <span className="muted" style={{ marginLeft: 10 }}>{msg}</span>}
      </div>
      <div className="card">
        <table>
          <thead><tr><th>名称</th><th>Base URL</th><th>Key</th><th>默认模型</th><th>操作</th></tr></thead>
          <tbody>
            {items.map((p) => (
              <tr key={p.id}>
                <td>{p.name}</td>
                <td className="muted">{p.baseUrl}</td>
                <td>{p.hasApiKey ? p.apiKey : <span className="muted">未设置</span>}</td>
                <td>{p.defaultModel ?? "-"}</td>
                <td>
                  <button className="btn ghost small" onClick={() => test(p.id)}>测试连接</button>{" "}
                  <button className="btn ghost small" onClick={() => fetchModels(p.id)}>拉取模型</button>{" "}
                  <button className="btn danger small" onClick={async () => { await api.del(`/api/llm-providers/${p.id}`); load(); }}>删除</button>
                  {models[p.id] && <div className="muted" style={{ marginTop: 4 }}>{models[p.id].slice(0, 12).join(", ")}{models[p.id].length > 12 ? " …" : ""}</div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function VoicePanel({ kind }: { kind: "tts" | "asr" }) {
  const [items, setItems] = useState<VoiceItem[]>([]);
  const [presets, setPresets] = useState<any[]>([]);
  const [form, setForm] = useState<any>({ name: "", vendor: "", baseUrl: "", credential: "", defaultVoice: "", defaultModel: "" });
  const [msg, setMsg] = useState("");
  const [voices, setVoices] = useState<Record<string, any[]>>({});

  const load = () => api.get("/api/voice-providers").then((r) => setItems(r.items.filter((x: VoiceItem) => x.kind === kind)));
  useEffect(() => { load(); api.get("/api/voice-providers/presets").then((r) => setPresets(r[kind])); }, [kind]);

  const create = async () => {
    try {
      if (!form.name || !form.vendor) throw new Error("名称和供应商必填");
      await api.post("/api/voice-providers", { ...form, kind });
      setForm({ name: "", vendor: "", baseUrl: "", credential: "", defaultVoice: "", defaultModel: "" });
      setMsg("已保存");
      load();
    } catch (e) { setMsg((e as Error).message); }
  };
  const test = async (id: string) => {
    const r = await api.post(`/api/voice-providers/${id}/test`);
    setMsg(r.ok ? `测试成功${r.note ? "：" + r.note : r.latencyMs ? `（${r.latencyMs}ms）` : ""}` : `测试失败：${r.error}`);
  };
  const loadVoices = async (id: string) => {
    const r = await api.get(`/api/voice-providers/${id}/voices`);
    setVoices({ ...voices, [id]: r.items ?? [] });
  };

  return (
    <div>
      <div className="card">
        <h3 className="muted">新增 {kind.toUpperCase()} 供应商</h3>
        <div className="row" style={{ marginBottom: 10 }}>
          {presets.map((p) => <button key={p.id} className="btn ghost small" onClick={() => setForm({ ...form, name: p.label, vendor: p.vendor, baseUrl: p.baseUrl })}>{p.label}</button>)}
        </div>
        <div className="grid2">
          <div className="field"><label>名称</label><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div className="field"><label>供应商（openai / edge / browser / local-http）</label><input value={form.vendor} onChange={(e) => setForm({ ...form, vendor: e.target.value })} /></div>
          <div className="field"><label>Base URL（browser 可留空）</label><input value={form.baseUrl} onChange={(e) => setForm({ ...form, baseUrl: e.target.value })} /></div>
          <div className="field"><label>凭据 / API Key（可留空）</label><input value={form.credential} onChange={(e) => setForm({ ...form, credential: e.target.value })} type="password" /></div>
          <div className="field"><label>默认音色（TTS）或默认模型（ASR）</label><input value={form.defaultVoice} onChange={(e) => setForm({ ...form, defaultVoice: e.target.value, defaultModel: e.target.value })} /></div>
        </div>
        <button className="btn" onClick={create}>保存</button>
        {msg && <span className="muted" style={{ marginLeft: 10 }}>{msg}</span>}
      </div>
      <div className="card">
        <table>
          <thead><tr><th>名称</th><th>类型</th><th>Base URL</th><th>凭据</th><th>默认音色/模型</th><th>操作</th></tr></thead>
          <tbody>
            {items.map((p) => (
              <tr key={p.id}>
                <td>{p.name}</td>
                <td><span className="tag">{p.vendor}</span></td>
                <td className="muted">{p.baseUrl || "-"}</td>
                <td>{p.hasCredential ? p.credential : <span className="muted">未设置</span>}</td>
                <td>{p.defaultVoice ?? p.defaultModel ?? "-"}</td>
                <td>
                  <button className="btn ghost small" onClick={() => test(p.id)}>测试</button>{" "}
                  {kind === "tts" && <button className="btn ghost small" onClick={() => loadVoices(p.id)}>列出音色</button>}{" "}
                  <button className="btn danger small" onClick={async () => { await api.del(`/api/voice-providers/${p.id}`); load(); }}>删除</button>
                  {voices[p.id] && <div className="muted" style={{ marginTop: 4 }}>{voices[p.id].map((v) => v.id).join(", ")}</div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
