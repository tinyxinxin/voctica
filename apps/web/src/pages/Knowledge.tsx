import React, { useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { Icon } from "../components/Icon.js";
import { FileDrop } from "../components/FileDrop.js";
import { Modal } from "../components/Modal.js";
import { useI18n } from "../i18n.js";
import { Select } from "../components/Select.js";

export function Knowledge() {
  const { t, locale } = useI18n();
  const [kbs, setKbs] = useState<any[]>([]);
  const [llms, setLlms] = useState<any[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [docs, setDocs] = useState<any[]>([]);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<any>({ name: "", embeddingProviderId: "", embeddingModel: "text-embedding-3-small" });
  const [msg, setMsg] = useState({ text: "", kind: "ok" as "ok" | "err" });
  const [search, setSearch] = useState("");
  const [hits, setHits] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);
  const [textName, setTextName] = useState("");
  const [textBody, setTextBody] = useState("");
  const [uploading, setUploading] = useState(false);
  const [editKb, setEditKb] = useState<any | null>(null);
  const timer = useRef<any>(null);

  const load = () => api.get("/api/knowledge-bases").then((r) => setKbs(r.items));
  useEffect(() => { load(); api.get("/api/llm-providers").then((r) => setLlms(r.items)); }, []);

  const selectedKb = kbs.find((k) => k.id === selected);

  useEffect(() => {
    if (!selected) return;
    const fetchDocs = () => api.get(`/api/knowledge-bases/${selected}/documents`).then((r) => setDocs(r.items));
    fetchDocs();
    timer.current = setInterval(fetchDocs, 1500);
    return () => clearInterval(timer.current);
  }, [selected]);

  const create = async () => {
    try {
      if (!form.name) throw new Error("Name is required");
      const r = await api.post("/api/knowledge-bases", { name: form.name, embeddingProviderId: form.embeddingProviderId || undefined, embeddingModel: form.embeddingModel });
      setCreating(false);
      setForm({ name: "", embeddingProviderId: "", embeddingModel: "text-embedding-3-small" });
      await load();
      setSelected(r.id);
      setMsg({ text: t("kb.created"), kind: "ok" });
    } catch (e) { setMsg({ text: (e as Error).message, kind: "err" }); }
  };

  const upload = async (file: File) => {
    if (!selected) return;
    setUploading(true);
    const fd = new FormData();
    fd.append("file", file);
    try {
      await api.upload(`/api/knowledge-bases/${selected}/documents`, fd);
      setMsg({ text: t("kb.uploaded", { name: file.name }), kind: "ok" });
      const r = await api.get(`/api/knowledge-bases/${selected}/documents`);
      setDocs(r.items);
    } catch (e) { setMsg({ text: (e as Error).message, kind: "err" }); }
    setUploading(false);
  };

  const addText = async () => {
    if (!selected || !textBody.trim()) return;
    await api.post(`/api/knowledge-bases/${selected}/text`, { name: textName || "Pasted text", text: textBody });
    setTextBody(""); setTextName("");
    setMsg({ text: t("kb.textAdded"), kind: "ok" });
  };

  const doSearch = async () => {
    if (!selected || !search.trim()) return;
    setSearching(true);
    try {
      const r = await api.post(`/api/knowledge-bases/${selected}/search`, { query: search, topK: 5, threshold: 0.25 });
      setHits(r.hits);
      setMsg({ text: t("kb.searchResult", { ms: r.tookMs, count: r.hits.length }), kind: "ok" });
    } catch (e) { setMsg({ text: (e as Error).message, kind: "err" }); }
    setSearching(false);
  };

  const totalDocs = kbs.reduce((s, k) => s + (k.docs || 0), 0);
  const totalChunks = kbs.reduce((s, k) => s + (k.chunks || 0), 0);
  const fmtDate = (d: string) => new Date(d).toLocaleString(locale);

  return (
    <div>
      <div className="stats">
        <div className="stat"><div className="stat-icon"><Icon name="layers" size={20} /></div><div><div className="stat-value">{kbs.length}</div><div className="stat-label">{t("kb.stat.kbs")}</div></div></div>
        <div className="stat"><div className="stat-icon"><Icon name="file" size={20} /></div><div><div className="stat-value">{totalDocs}</div><div className="stat-label">{t("kb.stat.docs")}</div></div></div>
        <div className="stat"><div className="stat-icon"><Icon name="knowledge" size={20} /></div><div><div className="stat-value">{totalChunks}</div><div className="stat-label">{t("kb.stat.chunks")}</div></div></div>
        <div className="stat"><div className="stat-icon"><Icon name="sparkles" size={20} /></div><div><div className="stat-value">{llms.length}</div><div className="stat-label">{t("kb.stat.providers")}</div></div></div>
      </div>

      <div className="card">
        <div className="card-head">
          <div className="card-title">
            <span className="icon-badge"><Icon name="knowledge" size={16} /></span>
            <div><h3>{t("kb.title")}</h3><div className="card-sub">{t("kb.subtitle")}</div></div>
          </div>
          <button className="btn primary" onClick={() => setCreating(true)}><Icon name="plus" size={16} /> {t("kb.new")}</button>
        </div>
        {msg.text && <div className={`alert ${msg.kind}`}><Icon name={msg.kind === "ok" ? "info" : "alert"} size={15} /><span>{msg.text}</span></div>}
        <div className="table-wrap">
          <table>
            <thead><tr><th>{t("kb.col.name")}</th><th>{t("kb.col.docs")}</th><th>{t("kb.col.chunks")}</th><th>{t("kb.col.embedModel")}</th><th>{t("kb.col.updated")}</th><th style={{ width: 180 }}>{t("kb.col.ops")}</th></tr></thead>
            <tbody>
              {kbs.length === 0 && (
                <tr><td colSpan={6}><div className="empty"><div className="empty-icon"><Icon name="knowledge" size={22} /></div>{t("kb.empty")}</div></td></tr>
              )}
              {kbs.map((kb) => (
                <tr key={kb.id} style={{ background: selected === kb.id ? "var(--brand-50)" : undefined }}>
                  <td><strong>{kb.name}</strong>{kb.description ? <div className="muted">{kb.description}</div> : null}</td>
                  <td>{kb.docs}</td><td>{kb.chunks}</td>
                  <td className="muted">{kb.embeddingModel ?? t("kb.embedNotSet")}</td>
                  <td className="muted">{fmtDate(kb.updatedAt)}</td>
                  <td className="actions">
                    <button className="btn ghost small" onClick={() => { setSelected(kb.id); setHits([]); setMsg({ text: "", kind: "ok" }); }}><Icon name="eye" size={13} /> {t("kb.manage")}</button>
                    <button className="btn ghost small" onClick={() => setEditKb({ ...kb })}><Icon name="edit" size={13} /></button>
                    <button className="btn danger-ghost small" onClick={async () => { await api.del(`/api/knowledge-bases/${kb.id}`); load(); if (selected === kb.id) setSelected(null); }}><Icon name="trash" size={13} /></button>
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
            <div className="card-head">
              <div className="card-title">
                <span className="icon-badge"><Icon name="upload" size={16} /></span>
                <div><h3>{t("kb.docsTitle", { name: selectedKb.name })}</h3><div className="card-sub">{t("kb.docsSubtitle")}</div></div>
              </div>
              <span className="tag brand"><span className="dot" />{t("kb.docCount", { count: docs.length })}</span>
            </div>
            <div className="grid2" style={{ gap: 16 }}>
              <div>
                <FileDrop accept=".pdf,.docx,.md,.txt,.html,.htm" title={t("kb.upload.title")} hint={t("kb.upload.hint")} icon="upload" busy={uploading} onFile={upload} />
                <div className="muted" style={{ marginTop: 8 }}>{t("kb.uploadNote")}</div>
              </div>
              <div className="card-filled">
                <div className="field" style={{ marginBottom: 8 }}><label>{t("kb.paste.title")}</label>
                  <input value={textName} onChange={(e) => setTextName(e.target.value)} placeholder={t("kb.paste.namePlaceholder")} />
                </div>
                <textarea className="input" style={{ minHeight: 74, marginBottom: 8 }} placeholder={t("kb.paste.placeholder")} value={textBody} onChange={(e) => setTextBody(e.target.value)} />
                <button className="btn soft" onClick={addText}><Icon name="plus" size={14} /> {t("kb.paste.btn")}</button>
              </div>
            </div>
            <div className="table-wrap" style={{ marginTop: 16 }}>
              <table>
                <thead><tr><th>{t("kb.col.file")}</th><th>{t("kb.col.size")}</th><th>{t("kb.col.chunks")}</th><th>{t("kb.col.status")}</th><th style={{ width: 90 }}>{t("kb.col.ops")}</th></tr></thead>
                <tbody>
                  {docs.length === 0 && <tr><td colSpan={5}><div className="empty">{t("kb.docsEmpty")}</div></td></tr>}
                  {docs.map((d) => (
                    <tr key={d.id}>
                      <td><strong>{d.name}</strong></td>
                      <td className="muted">{Math.max(1, Math.round((d.size ?? 0) / 1024))} KB</td>
                      <td>{d.chunks}</td>
                      <td>
                        <span className={`tag ${d.status === "ready" ? "ok" : d.status === "failed" ? "danger" : "warn"}`}>
                          <span className="dot" />{t(`kb.status.${d.status}` as any)}
                        </span>
                        {d.error && <div className="err" style={{ marginTop: 4, fontSize: 12 }}>{d.error}</div>}
                      </td>
                      <td className="actions"><button className="btn danger-ghost small" onClick={async () => { await api.del(`/api/knowledge-bases/${selected}/documents/${d.id}`); setDocs(docs.filter((x) => x.id !== d.id)); }}><Icon name="trash" size={13} /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card">
            <div className="card-head">
              <div className="card-title">
                <span className="icon-badge"><Icon name="search" size={16} /></span>
                <div><h3>{t("kb.search.title")}</h3><div className="card-sub">{t("kb.search.subtitle")}</div></div>
              </div>
            </div>
            <div className="row">
              <input className="input" style={{ flex: 1, minWidth: 220 }} value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("kb.search.placeholder")} onKeyDown={(e) => e.key === "Enter" && doSearch()} />
              <button className="btn primary" onClick={doSearch} disabled={searching}>{searching ? t("kb.searching") : t("kb.search.btn")}</button>
            </div>
            {hits.length === 0 && search && !searching && <div className="muted" style={{ marginTop: 12 }}>{t("kb.search.noHit")}</div>}
            {hits.map((h, i) => (
              <div key={i} className="hit">
                <div className="hit-meta"><span>{h.docName} · #{h.ord + 1}</span><span>{t("kb.hit.similarity", { score: h.score.toFixed(3) })}</span></div>
                <div className="hit-body">{h.content.slice(0, 400)}{h.content.length > 400 ? "…" : ""}</div>
              </div>
            ))}
          </div>
        </>
      )}

      {creating && (
        <Modal
          title={t("kb.create.title")}
          subtitle={t("kb.create.subtitle")}
          onClose={() => setCreating(false)}
          footer={<><button className="btn ghost" onClick={() => setCreating(false)}>{t("common.cancel")}</button><button className="btn primary" onClick={create}>{t("common.create")}</button></>}
        >
          <div className="field"><label>{t("kb.field.name")}</label><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={t("kb.field.namePlaceholder")} autoFocus /></div>
          <div className="grid2">
            <div className="field"><label>{t("kb.field.embedProvider")}</label>
              <Select
                value={form.embeddingProviderId || null}
                onChange={(v) => setForm({ ...form, embeddingProviderId: v ?? "" })}
                placeholder={t("kb.field.embedNone")}
                nullable
                emptyOptionLabel={t("kb.field.embedNone")}
                options={llms.map((l) => ({ value: l.id, label: l.name }))}
              />
            </div>
            <div className="field"><label>{t("kb.field.embedModel")}</label><input value={form.embeddingModel} onChange={(e) => setForm({ ...form, embeddingModel: e.target.value })} /></div>
          </div>
        </Modal>
      )}

      {editKb && (
        <Modal
          title={t("kb.editTitle")}
          onClose={() => setEditKb(null)}
          footer={<><button className="btn ghost" onClick={() => setEditKb(null)}>{t("common.cancel")}</button><button className="btn primary" onClick={async () => { await api.put(`/api/knowledge-bases/${editKb.id}`, { name: editKb.name, description: editKb.description, embeddingProviderId: editKb.embeddingProviderId, embeddingModel: editKb.embeddingModel, chunkSize: editKb.chunkSize, overlap: editKb.overlap }); setEditKb(null); load(); }}>{t("common.save")}</button></>}
        >
          <div className="field"><label>{t("kb.field.name")}</label><input value={editKb.name} onChange={(e) => setEditKb({ ...editKb, name: e.target.value })} /></div>
          <div className="field"><label>{t("kb.field.desc")}</label><input value={editKb.description ?? ""} onChange={(e) => setEditKb({ ...editKb, description: e.target.value })} /></div>
        </Modal>
      )}
    </div>
  );
}
