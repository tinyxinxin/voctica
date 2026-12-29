import React, { useEffect, useState } from "react";
import { api } from "../api.js";

export function Agents() {
  const [items, setItems] = useState<any[]>([]);
  const [llms, setLlms] = useState<any[]>([]);
  const [voices, setVoices] = useState<any[]>([]);
  const [avatars, setAvatars] = useState<any[]>([]);
  const [kbs, setKbs] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [msg, setMsg] = useState("");
  const [embedKey, setEmbedKey] = useState("");
  const [testText, setTestText] = useState("你好，介绍一下你自己");
  const [testOut, setTestOut] = useState("");

  const load = () => api.get("/api/agents").then((r) => setItems(r.items));
  useEffect(() => {
    load();
    api.get("/api/llm-providers").then((r) => setLlms(r.items));
    api.get("/api/voice-providers").then((r) => setVoices(r.items));
    api.get("/api/avatars").then((r) => setAvatars(r.items));
    api.get("/api/knowledge-bases").then((r) => setKbs(r.items));
  }, []);

  const create = async () => {
    const r = await api.post("/api/agents", { name: `新智能体 ${items.length + 1}` });
    await load();
    setSelected({ id: r.id, name: `新智能体 ${items.length + 1}`, kbIds: [], citations: true });
    setEmbedKey(""); setTestOut("");
  };

  const save = async () => {
    try {
      await api.put(`/api/agents/${selected.id}`, selected);
      setMsg("已保存");
      load();
    } catch (e) { setMsg((e as Error).message); }
  };
  const publish = async () => {
    try {
      await api.put(`/api/agents/${selected.id}`, selected);
      await api.post(`/api/agents/${selected.id}/publish`);
      setMsg("已发布；可生成嵌入代码并在示例页试用");
      load();
    } catch (e) { setMsg((e as Error).message); }
  };
  const makeKey = async () => {
    const r = await api.post(`/api/agents/${selected.id}/keys`, {});
    setEmbedKey(r.key);
    setMsg("已生成嵌入 Key（仅显示一次）");
  };
  const testChat = async () => {
    setTestOut("…");
    try {
      const r = await api.post(`/api/agents/${selected.id}/test-chat`, { text: testText });
      setTestOut(r.error ? `错误：${r.error}` : `${r.text}\n\n耗时 ${r.tookMs}ms；引用：${(r.citations ?? []).map((c: any) => c.docName).join("、") || "无"}`);
    } catch (e) { setTestOut((e as Error).message); }
  };

  const ttsList = voices.filter((v) => v.kind === "tts");
  const asrList = voices.filter((v) => v.kind === "asr");
  const statusTag = (s: string) => <span className={`tag ${s === "published" ? "ok" : ""}`}>{s === "published" ? "已发布" : "草稿"}</span>;

  return (
    <div>
      <div className="card">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <div className="chips">
            {items.map((a) => (
              <button key={a.id} className={`chip ${selected?.id === a.id ? "active" : ""}`} onClick={() => { setSelected({ ...a, kbIds: a.kbIds ?? [] }); setEmbedKey(""); setTestOut(""); setMsg(""); }}>
                {a.name}
              </button>
            ))}
            {items.length === 0 && <span className="muted">还没有智能体</span>}
          </div>
          <button className="btn" onClick={create}>新建智能体</button>
        </div>
      </div>

      {selected && (
        <>
          <div className="card">
            <div className="card-head">
              <h3>{selected.name} · 配置</h3>
              <div className="row">
                {statusTag(selected.status ?? "draft")}
                <button className="btn ghost small" onClick={makeKey}>生成嵌入 Key</button>
                <button className="btn ghost small" onClick={publish}>保存并发布</button>
                <button className="btn small" onClick={save}>保存</button>
              </div>
            </div>
            {msg && <div className="muted" style={{ marginBottom: 10 }}>{msg}</div>}
            <div className="grid2">
              <div className="field"><label>名称</label><input value={selected.name ?? ""} onChange={(e) => setSelected({ ...selected, name: e.target.value })} /></div>
              <div className="field"><label>关联大模型供应商</label>
                <select value={selected.llmProviderId ?? ""} onChange={(e) => setSelected({ ...selected, llmProviderId: e.target.value || null })}>
                  <option value="">请选择</option>
                  {llms.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
              </div>
              <div className="field"><label>模型</label><input value={selected.model ?? ""} onChange={(e) => setSelected({ ...selected, model: e.target.value })} placeholder="gpt-4o-mini / qwen2.5:7b（留空用供应商默认）" /></div>
              <div className="field"><label>Temperature</label><input type="number" step="0.1" value={selected.temperature ?? 0.3} onChange={(e) => setSelected({ ...selected, temperature: Number(e.target.value) })} /></div>
              <div className="field" style={{ gridColumn: "1 / -1" }}><label>System Prompt（提示词）</label><textarea value={selected.systemPrompt ?? ""} onChange={(e) => setSelected({ ...selected, systemPrompt: e.target.value })} placeholder="你是一名专业的客服，用简洁友好的中文回答…" /></div>
              <div className="field"><label>关联知识库</label>
                <select multiple value={selected.kbIds ?? []} onChange={(e) => setSelected({ ...selected, kbIds: Array.from(e.target.selectedOptions).map((o) => o.value) })}>
                  {kbs.map((kb) => <option key={kb.id} value={kb.id}>{kb.name}（{kb.chunks} 段）</option>)}
                </select>
                <span className="hint">按住 Ctrl / ⌘ 可多选</span>
              </div>
              <div className="field"><label>形象</label>
                <select value={selected.avatarId ?? ""} onChange={(e) => setSelected({ ...selected, avatarId: e.target.value || null })}>
                  <option value="">无</option>
                  {avatars.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </div>
              <div className="field"><label>TTS 供应商</label>
                <select value={selected.ttsProviderId ?? ""} onChange={(e) => setSelected({ ...selected, ttsProviderId: e.target.value || null })}>
                  <option value="">无（只返回文本）</option>
                  {ttsList.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                </select>
              </div>
              <div className="field"><label>TTS 音色 ID</label><input value={selected.ttsVoice ?? ""} onChange={(e) => setSelected({ ...selected, ttsVoice: e.target.value })} placeholder="alloy / zh-CN-XiaoxiaoNeural" /></div>
              <div className="field"><label>ASR 供应商</label>
                <select value={selected.asrProviderId ?? ""} onChange={(e) => setSelected({ ...selected, asrProviderId: e.target.value || null })}>
                  <option value="">无</option>
                  {asrList.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                </select>
              </div>
              <div className="field"><label>ASR 语言</label><input value={selected.asrLanguage ?? "zh"} onChange={(e) => setSelected({ ...selected, asrLanguage: e.target.value })} /></div>
              <div className="field" style={{ gridColumn: "1 / -1" }}><label>开场白</label><input value={selected.greeting ?? ""} onChange={(e) => setSelected({ ...selected, greeting: e.target.value })} placeholder="你好，我是小美，有什么可以帮你？" /></div>
              <div className="field" style={{ gridColumn: "1 / -1" }}><label>知识库无命中时的兜底话术</label><input value={selected.fallbackText ?? ""} onChange={(e) => setSelected({ ...selected, fallbackText: e.target.value })} /></div>
              <div className="field"><label>Top-K</label><input type="number" value={selected.topK ?? 5} onChange={(e) => setSelected({ ...selected, topK: Number(e.target.value) })} /></div>
              <div className="field"><label>相似度阈值</label><input type="number" step="0.05" value={selected.scoreThreshold ?? 0.3} onChange={(e) => setSelected({ ...selected, scoreThreshold: Number(e.target.value) })} /></div>
              <div className="field"><label>最大上下文轮数</label><input type="number" value={selected.maxTurns ?? 8} onChange={(e) => setSelected({ ...selected, maxTurns: Number(e.target.value) })} /></div>
              <div className="field"><label>最大输出 token</label><input type="number" value={selected.maxTokens ?? 800} onChange={(e) => setSelected({ ...selected, maxTokens: Number(e.target.value) })} /></div>
            </div>
          </div>

          {embedKey && (
            <div className="card">
              <div className="card-head"><h3>嵌入代码</h3><span className="muted">Key 仅显示一次，请妥善保存</span></div>
              <pre>{`<!-- 1) 引入 SDK（由服务端托管） -->\n<script src="${location.origin}/sdk/dhs.iife.js"></script>\n<!-- 2) 初始化 -->\n<script>\n  const dh = new DigitalHuman.DigitalHuman({ agentKey: "${embedKey}", baseUrl: "${location.origin}" });\n  dh.start();\n</script>\n<!-- 或独立页面：${location.origin}/embed/${embedKey} -->`}</pre>
            </div>
          )}

          <div className="card">
            <div className="card-head"><h3>对话测试</h3><span className="muted">文本 → LLM → 知识库</span></div>
            <div className="row" style={{ marginBottom: 12 }}>
              <input className="input" style={{ flex: 1, minWidth: 220 }} value={testText} onChange={(e) => setTestText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && testChat()} />
              <button className="btn" onClick={testChat}>发送测试</button>
            </div>
            <pre>{testOut || "// 输入问题后点击发送测试\n// 这里会显示模型回答、耗时与引用的文档"}</pre>
          </div>
        </>
      )}
    </div>
  );
}
