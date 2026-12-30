import React, { useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { Icon } from "../components/Icon.js";
import { FileDrop } from "../components/FileDrop.js";
import { useI18n } from "../i18n.js";

/**
 * Knowledge base detail page — documents, upload, paste text and retrieval test.
 * Reached from the knowledge card grid via #/knowledge/:id.
 */
export function KnowledgeDetail({ id, onBack }: { id: string; onBack: () => void }) {
  const { t, locale } = useI18n();
  const [kb, setKb] = useState<any | null>(null);
  const [docs, setDocs] = useState<any[]>([]);
  const [msg, setMsg] = useState({ text: "", kind: "ok" as "ok" | "err" });
  const [search, setSearch] = useState("");
  const [hits, setHits] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);
  const [textName, setTextName] = useState("");
  const [textBody, setTextBody] = useState("");
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(true);
  const timer = useRef<any>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([api.get("/api/knowledge-bases"), api.get(`/api/knowledge-bases/${id}/documents`).catch(() => null)])
      .then(([list, d]) => {
        if (!active) return;
        setKb(list.items.find((k: any) => k.id === id) ?? null);
        if (d) setDocs(d.items);
        setLoading(false);
      });
    const fetchDocs = () => api.get(`/api/knowledge-bases/${id}/documents`).then((r) => { if (active) setDocs(r.items); }).catch(() => undefined);
    timer.current = setInterval(fetchDocs, 1500);
    return () => { active = false; clearInterval(timer.current); };
  }, [id]);

  const upload = async (file: File) => {
    setUploading(true);
    const fd = new FormData();
    fd.append("file", file);
    try {
      await api.upload(`/api/knowledge-bases/${id}/documents`, fd);
      setMsg({ text: t("kb.uploaded", { name: file.name }), kind: "ok" });
      const r = await api.get(`/api/knowledge-bases/${id}/documents`);
      setDocs(r.items);
    } catch (e) { setMsg({ text: (e as Error).message, kind: "err" }); }
    setUploading(false);
  };

  const addText = async () => {
    if (!textBody.trim()) return;
    await api.post(`/api/knowledge-bases/${id}/text`, { name: textName || "Pasted text", text: textBody });
    setTextBody(""); setTextName("");
    setMsg({ text: t("kb.textAdded"), kind: "ok" });
  };

  const doSearch = async () => {
    if (!search.trim()) return;
    setSearching(true);
    try {
      const r = await api.post(`/api/knowledge-bases/${id}/search`, { query: search, topK: 5, threshold: 0.25 });
      setHits(r.hits);
      setMsg({ text: t("kb.searchResult", { ms: r.tookMs, count: r.hits.length }), kind: "ok" });
    } catch (e) { setMsg({ text: (e as Error).message, kind: "err" }); }
    setSearching(false);
  };

  if (loading) return <div className="detail-loading"><div className="muted">{t("loading")}</div></div>;
  if (!kb) {
    return (
      <div className="detail">
        <div className="detail-head">
          <button className="btn ghost small" onClick={onBack}><Icon name="chevronRight" size={14} className="flip-x" /> {t("common.back")}</button>
        </div>
        <div className="empty"><div className="empty-icon"><Icon name="knowledge" size={22} /></div>{t("kb.notFound")}</div>
      </div>
    );
  }

  return (
    <div className="detail">
      <div className="detail-head">
        <button className="btn ghost small" onClick={onBack}><Icon name="chevronRight" size={14} className="flip-x" /> {t("common.back")}</button>
        <div className="detail-title">
          <h3>{kb.name}</h3>
          <span className="tag brand"><span className="dot" />{t("kb.docCount", { count: docs.length })}</span>
          <span className="muted">{kb.embeddingModel ? `${kb.embeddingModel}` : t("kb.noEmbedding")}</span>
        </div>
      </div>
      {msg.text && <div className={`alert ${msg.kind}`}><Icon name={msg.kind === "ok" ? "info" : "alert"} size={15} /><span>{msg.text}</span></div>}

      <div className="card">
        <div className="card-head">
          <div className="card-title">
            <span className="icon-badge"><Icon name="upload" size={16} /></span>
            <div><h3>{t("kb.docsTitle", { name: kb.name })}</h3><div className="card-sub">{t("kb.docsSubtitle")}</div></div>
          </div>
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
                  <td className="actions"><button className="btn danger-ghost small" onClick={async () => { await api.del(`/api/knowledge-bases/${id}/documents/${d.id}`); setDocs(docs.filter((x) => x.id !== d.id)); }}><Icon name="trash" size={13} /></button></td>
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
    </div>
  );
}
