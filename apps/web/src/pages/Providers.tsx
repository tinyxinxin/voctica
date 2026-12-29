import React, { useEffect, useState } from "react";
import { api } from "../api.js";

interface LlmItem { id: string; name: string; baseUrl: string; apiKey: string; hasApiKey: boolean; defaultModel?: string }
interface VoiceItem { id: string; name: string; kind: string; vendor: string; baseUrl?: string; credential?: string; hasCredential?: boolean; defaultVoice?: string; defaultModel?: string }

export function Providers() {
  const [tab, setTab] = useState<"llm" | "tts" | "asr">("llm");
  return (
    <div>
      <div className="tabs">
        <button className={tab === "llm" ? "active" : ""} onClick={() => setTab("llm")}>大模型</button>
        <button className={tab === "tts" ? "active" : ""} onClick={() => setTab("tts")}>语音合成 (TTS)</button>
        <button className={tab === "asr" ? "active" : ""} onClick={() => setTab("asr")}>语音识别 (ASR)</button>
      </div>
      {tab === "llm" ? <LlmPanel /> : <VoicePanel kind={tab} />}
    </div>
  );
}

function Msg({ text, kind }: { text: string; kind?: "" | "ok" | "err" }) {
  if (!text) return null;
  return <div className={kind === "err" ? "err" : "muted"} style={{ marginTop: 10 }}>{text}</div>;
}

function LlmPanel() {
  const [items, setItems] = useState<LlmItem[]>([]);
  const [presets, setPresets] = useState<any[]>([]);
  const [form, setForm] = useState<any>({ name: "", baseUrl: "", apiKey: "", defaultModel: "" });
  const [msg, setMsg] = useState({ text: "", kind: "" as "" | "ok" | "err" });
  const [models, setModels] = useState<Record<string, string[]>>({});

  const load = () => api.get("/api/llm-providers").then((r) => setItems(r.items));
  useEffect(() => { load(); api.get("/api/llm-providers/presets").then((r) => setPresets(r.presets)); }, []);

  const create = async () => {
    try {
      if (!form.name || !form.baseUrl) throw new Error("名称和 Base URL 必填");
      await api.post("/api/llm-providers", form);
      setForm({ name: "", baseUrl: "", apiKey: "", defaultModel: "" });
      setMsg({ text: "已保存，可点击「测试连接」验证", kind: "ok" });
      load();
    } catch (e) { setMsg({ text: (e as Error).message, kind: "err" }); }
  };
  const test = async (id: string) => {
    const r = await api.post(`/api/llm-providers/${id}/test`);
    setMsg({ text: r.ok ? `连接成功（${r.latencyMs ?? 0}ms，${r.models?.length ?? 0} 个模型）` : `连接失败：${r.error}`, kind: r.ok ? "ok" : "err" });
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
        <div className="card-head"><h3>新增大模型</h3><span className="muted">OpenAI 兼容 · 云端与本地 Ollama / vLLM</span></div>
        <div className="chips" style={{ marginBottom: 14 }}>
          {presets.map((p) => <button key={p.id} className="chip" onClick={() => applyPreset(p)}>{p.label}</button>)}
        </div>
        <div className="grid2">
          <div className="field"><label>名称</label><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="例如：DeepSeek" /></div>
          <div className="field"><label>Base URL</label><input value={form.baseUrl} onChange={(e) => setForm({ ...form, baseUrl: e.target.value })} placeholder="https://api.openai.com/v1" /></div>
          <div className="field"><label>API Key</label><input value={form.apiKey} onChange={(e) => setForm({ ...form, apiKey: e.target.value })} type="password" placeholder="本地模型通常不需要" /></div>
          <div className="field"><label>默认模型（可选）</label><input value={form.defaultModel} onChange={(e) => setForm({ ...form, defaultModel: e.target.value })} placeholder="gpt-4o-mini / qwen2.5:7b" /></div>
        </div>
        <button className="btn" onClick={create}>保存</button>
        <Msg {...msg} />
      </div>
      <div className="card">
        <div className="card-head"><h3>已配置的大模型</h3><span className="muted">{items.length} 个</span></div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>名称</th><th>Base URL</th><th>API Key</th><th>默认模型</th><th>操作</th></tr></thead>
            <tbody>
              {items.length === 0 && <tr><td colSpan={5}><div className="empty">还没有配置大模型，选择上方预设或手动填写 Base URL 开始。</div></td></tr>}
              {items.map((p) => (
                <tr key={p.id}>
                  <td><strong>{p.name}</strong></td>
                  <td className="muted">{p.baseUrl}</td>
                  <td>{p.hasApiKey ? <code>{p.apiKey}</code> : <span className="muted">未设置</span>}</td>
                  <td>{p.defaultModel ?? <span className="muted">-</span>}</td>
                  <td className="actions">
                    <button className="btn ghost small" onClick={() => test(p.id)}>测试连接</button>
                    <button className="btn ghost small" onClick={() => fetchModels(p.id)}>拉取模型</button>
                    <button className="btn danger small" onClick={async () => { await api.del(`/api/llm-providers/${p.id}`); load(); }}>删除</button>
                    {models[p.id] && <div className="muted" style={{ marginTop: 6 }}>{models[p.id].slice(0, 12).join(", ")}{models[p.id].length > 12 ? " …" : ""}</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function VoicePanel({ kind }: { kind: "tts" | "asr" }) {
  const [items, setItems] = useState<VoiceItem[]>([]);
  const [presets, setPresets] = useState<any[]>([]);
  const [form, setForm] = useState<any>({ name: "", vendor: "", baseUrl: "", credential: "", defaultVoice: "", defaultModel: "" });
  const [msg, setMsg] = useState({ text: "", kind: "" as "" | "ok" | "err" });
  const [voices, setVoices] = useState<Record<string, any[]>>({});

  const load = () => api.get("/api/voice-providers").then((r) => setItems(r.items.filter((x: VoiceItem) => x.kind === kind)));
  useEffect(() => { load(); api.get("/api/voice-providers/presets").then((r) => setPresets(r[kind])); }, [kind]);

  const create = async () => {
    try {
      if (!form.name || !form.vendor) throw new Error("名称和供应商必填");
      await api.post("/api/voice-providers", { ...form, kind });
      setForm({ name: "", vendor: "", baseUrl: "", credential: "", defaultVoice: "", defaultModel: "" });
      setMsg({ text: "已保存", kind: "ok" });
      load();
    } catch (e) { setMsg({ text: (e as Error).message, kind: "err" }); }
  };
  const test = async (id: string) => {
    const r = await api.post(`/api/voice-providers/${id}/test`);
    setMsg({ text: r.ok ? `测试成功${r.note ? "：" + r.note : r.latencyMs ? `（${r.latencyMs}ms）` : ""}` : `测试失败：${r.error}`, kind: r.ok ? "ok" : "err" });
  };
  const loadVoices = async (id: string) => {
    const r = await api.get(`/api/voice-providers/${id}/voices`);
    setVoices({ ...voices, [id]: r.items ?? [] });
  };

  return (
    <div>
      <div className="card">
        <div className="card-head"><h3>新增 {kind.toUpperCase()} 供应商</h3><span className="muted">云端 · 本地 HTTP · 浏览器端</span></div>
        <div className="chips" style={{ marginBottom: 14 }}>
          {presets.map((p) => <button key={p.id} className="chip" onClick={() => setForm({ ...form, name: p.label, vendor: p.vendor, baseUrl: p.baseUrl })}>{p.label}</button>)}
        </div>
        <div className="grid2">
          <div className="field"><label>名称</label><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div className="field"><label>供应商</label>
            <select value={form.vendor} onChange={(e) => setForm({ ...form, vendor: e.target.value })}>
              <option value="">请选择（openai / edge / browser / local-http）</option>
              <option value="openai">openai</option>
              <option value="edge">edge</option>
              <option value="browser">browser</option>
              <option value="local-http">local-http</option>
            </select>
          </div>
          <div className="field"><label>Base URL（browser 可留空）</label><input value={form.baseUrl} onChange={(e) => setForm({ ...form, baseUrl: e.target.value })} /></div>
          <div className="field"><label>凭据 / API Key（可留空）</label><input value={form.credential} onChange={(e) => setForm({ ...form, credential: e.target.value })} type="password" /></div>
          <div className="field"><label>{kind === "tts" ? "默认音色" : "默认模型"}</label><input value={form.defaultVoice} onChange={(e) => setForm({ ...form, defaultVoice: e.target.value, defaultModel: e.target.value })} placeholder={kind === "tts" ? "zh-CN-XiaoxiaoNeural" : "whisper-1"} /></div>
        </div>
        <button className="btn" onClick={create}>保存</button>
        <Msg {...msg} />
      </div>
      <div className="card">
        <div className="card-head"><h3>已配置的 {kind.toUpperCase()} 供应商</h3><span className="muted">{items.length} 个</span></div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>名称</th><th>类型</th><th>Base URL</th><th>凭据</th><th>默认音色 / 模型</th><th>操作</th></tr></thead>
            <tbody>
              {items.length === 0 && <tr><td colSpan={6}><div className="empty">还没有配置 {kind.toUpperCase()} 供应商。</div></td></tr>}
              {items.map((p) => (
                <tr key={p.id}>
                  <td><strong>{p.name}</strong></td>
                  <td><span className="tag brand">{p.vendor}</span></td>
                  <td className="muted">{p.baseUrl || "-"}</td>
                  <td>{p.hasCredential ? <code>{p.credential}</code> : <span className="muted">未设置</span>}</td>
                  <td>{p.defaultVoice ?? p.defaultModel ?? <span className="muted">-</span>}</td>
                  <td className="actions">
                    <button className="btn ghost small" onClick={() => test(p.id)}>测试</button>
                    {kind === "tts" && <button className="btn ghost small" onClick={() => loadVoices(p.id)}>列出音色</button>}
                    <button className="btn danger small" onClick={async () => { await api.del(`/api/voice-providers/${p.id}`); load(); }}>删除</button>
                    {voices[p.id] && <div className="muted" style={{ marginTop: 6 }}>{voices[p.id].map((v) => v.id).join(", ")}</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
