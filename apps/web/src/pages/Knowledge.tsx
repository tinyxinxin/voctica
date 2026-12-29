import React, { useEffect, useState } from "react";
import { api } from "../api.js";

export function Knowledge() {
  const [kbs, setKbs] = useState<any[]>([]);
  const [llms, setLlms] = useState<any[]>([]);
  const [name, setName] = useState("");
  const [embProvider, setEmbProvider] = useState("");
  const [embModel, setEmbModel] = useState("text-embedding-3-small");
  const [selected, setSelected] = useState<string | null>(null);
  const [docs, setDocs] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [hits, setHits] = useState<any[]>([]);
  const [msg, setMsg] = useState("");
  const [textName, setTextName] = useState("");
  const [textBody, setTextBody] = useState("");

  const load = () => api.get("/api/knowledge-bases").then((r) => setKbs(r.items));
  useEffect(() => { load(); api.get("/api/llm-providers").then((r) => setLlms(r.items)); }, []);
  useEffect(() => {
    if (!selected) return;
    api.get(`/api/knowledge-bases/${selected}/documents`).then((r) => setDocs(r.items));
    const t = setInterval(() => api.get(`/api/knowledge-bases/${selected}/documents`).then((r) => setDocs(r.items)), 1500);
    return () => clearInterval(t);
  }, [selected]);

  const create = async () => {
    try {
      if (!name) throw new Error("名称必填");
      const r = await api.post("/api/knowledge-bases", { name, embeddingProviderId: embProvider || undefined, embeddingModel: embModel });
      setName("");
      setSelected(r.id);
      setMsg("知识库已创建，请上传文档");
      load();
    } catch (e) { setMsg((e as Error).message); }
  };
  const upload = async (file: File) => {
    if (!selected) return;
    const form = new FormData();
    form.append("file", file);
    try {
      await api.upload(`/api/knowledge-bases/${selected}/documents`, form);
      setMsg(`已上传 ${file.name}，正在解析/索引…`);
    } catch (e) { setMsg((e as Error).message); }
  };
  const addText = async () => {
    if (!selected || !textBody.trim()) return;
    await api.post(`/api/knowledge-bases/${selected}/text`, { name: textName || "粘贴文本", text: textBody });
    setTextBody("");
    setMsg("文本已提交索引");
  };
  const doSearch = async () => {
    if (!selected || !search.trim()) return;
    try {
      const r = await api.post(`/api/knowledge-bases/${selected}/search`, { query: search, topK: 5, threshold: 0.25 });
      setHits(r.hits);
      setMsg(`检索耗时 ${r.tookMs}ms，命中 ${r.hits.length} 段`);
    } catch (e) { setMsg((e as Error).message); }
  };
  const selectedKb = kbs.find((k) => k.id === selected);

  return (
    <div>
      <div className="card">
        <div className="card-head"><h3>新建知识库</h3><span className="muted">分块 → 向量化 → 检索</span></div>
        <div className="grid2">
          <div className="field"><label>名称</label><input value={name} onChange={(e) => setName(e.target.value)} placeholder="例如：产品手册" /></div>
          <div className="field"><label>Embedding 供应商</label>
            <select value={embProvider} onChange={(e) => setEmbProvider(e.target.value)}>
              <option value="">（不设置，索引不做向量）</option>
              {llms.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </div>
          <div className="field"><label>Embedding 模型</label><input value={embModel} onChange={(e) => setEmbModel(e.target.value)} /></div>
        </div>
        <button className="btn" onClick={create}>新建知识库</button>
        {msg && <div className="muted" style={{ marginTop: 10 }}>{msg}</div>}
      </div>

      <div className="card">
        <div className="card-head"><h3>全部知识库</h3><span className="muted">{kbs.length} 个</span></div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>名称</th><th>文档数</th><th>分块数</th><th>更新时间</th><th>操作</th></tr></thead>
            <tbody>
              {kbs.length === 0 && <tr><td colSpan={5}><div className="empty">还没有知识库，先在上面创建一个。</div></td></tr>}
              {kbs.map((kb) => (
                <tr key={kb.id} style={{ background: selected === kb.id ? "var(--brand-1)" : undefined }}>
                  <td><strong>{kb.name}</strong></td><td>{kb.docs}</td><td>{kb.chunks}</td><td className="muted">{kb.updatedAt}</td>
                  <td className="actions">
                    <button className="btn ghost small" onClick={() => { setSelected(kb.id); setHits([]); }}>管理</button>
                    <button className="btn danger small" onClick={async () => { await api.del(`/api/knowledge-bases/${kb.id}`); load(); if (selected === kb.id) setSelected(null); }}>删除</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {selected && selectedKb && (
        <>
          <div className="card">
            <div className="card-head"><h3>{selectedKb.name} · 文档</h3><span className="muted">支持 PDF / DOCX / MD / TXT / HTML</span></div>
            <div className="row" style={{ marginBottom: 12 }}>
              <input className="input" style={{ maxWidth: 320 }} type="file" accept=".pdf,.docx,.md,.txt,.html,.htm" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
              <span className="muted">PDF 需 pdftotext 或安装 poppler-utils；DOCX 需 unzip</span>
            </div>
            <div className="row" style={{ marginBottom: 14, alignItems: "flex-start" }}>
              <input className="input" style={{ width: 200 }} placeholder="文本名称" value={textName} onChange={(e) => setTextName(e.target.value)} />
              <textarea className="input" style={{ flex: 1, minWidth: 240, minHeight: 60 }} placeholder="或直接粘贴纯文本" value={textBody} onChange={(e) => setTextBody(e.target.value)} />
              <button className="btn" onClick={addText}>添加文本</button>
            </div>
            <div className="table-wrap">
              <table>
                <thead><tr><th>文件</th><th>大小</th><th>分块</th><th>状态</th><th>操作</th></tr></thead>
                <tbody>
                  {docs.length === 0 && <tr><td colSpan={5}><div className="empty">还没有文档，上传或粘贴一段文本开始建索引。</div></td></tr>}
                  {docs.map((d) => (
                    <tr key={d.id}>
                      <td><strong>{d.name}</strong></td><td className="muted">{Math.round((d.size ?? 0) / 1024)} KB</td><td>{d.chunks}</td>
                      <td><span className={`tag ${d.status === "ready" ? "ok" : d.status === "failed" ? "warn" : ""}`}>{d.status}</span>{d.error && <div className="err" style={{ marginTop: 4 }}>{d.error}</div>}</td>
                      <td className="actions"><button className="btn danger small" onClick={async () => { await api.del(`/api/knowledge-bases/${selected}/documents/${d.id}`); setDocs(docs.filter((x) => x.id !== d.id)); }}>删除</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div className="card">
            <div className="card-head"><h3>检索测试</h3><span className="muted">输入问题，查看命中的分块</span></div>
            <div className="row">
              <input className="input" style={{ flex: 1, minWidth: 220 }} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="输入问题，查看命中的分块" onKeyDown={(e) => e.key === "Enter" && doSearch()} />
              <button className="btn" onClick={doSearch}>检索</button>
            </div>
            {hits.length === 0 && search && <div className="muted" style={{ marginTop: 12 }}>没有命中，调低阈值或检查文档是否已完成索引。</div>}
            {hits.map((h, i) => (
              <div key={i} className="hit">
                <div className="hit-meta">{h.docName} · #{h.ord + 1} · 相似度 {h.score.toFixed(3)}</div>
                <div className="hit-body">{h.content.slice(0, 400)}{h.content.length > 400 ? "…" : ""}</div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
