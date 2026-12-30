import React, { useEffect, useState } from "react";
import { api } from "../api.js";
import { Icon } from "../components/Icon.js";
import { Modal } from "../components/Modal.js";
import { useI18n } from "../i18n.js";
import { Select } from "../components/Select.js";

/**
 * Knowledge base list — stats + card grid. Managing documents / retrieval tests
 * happens on the dedicated detail page (#/knowledge/:id).
 */
export function Knowledge({ onOpen }: { onOpen: (id: string) => void }) {
  const { t, locale } = useI18n();
  const [kbs, setKbs] = useState<any[]>([]);
  const [llms, setLlms] = useState<any[]>([]);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<any>({ name: "", embeddingProviderId: "", embeddingModel: "text-embedding-3-small" });
  const [msg, setMsg] = useState({ text: "", kind: "ok" as "ok" | "err" });
  const [editKb, setEditKb] = useState<any | null>(null);

  const load = () => api.get("/api/knowledge-bases").then((r) => setKbs(r.items));
  useEffect(() => { load(); api.get("/api/llm-providers").then((r) => setLlms(r.items)); }, []);

  const create = async () => {
    try {
      if (!form.name) throw new Error(t("providers.field.name") + " is required");
      const r = await api.post("/api/knowledge-bases", { name: form.name, embeddingProviderId: form.embeddingProviderId || undefined, embeddingModel: form.embeddingModel });
      setCreating(false);
      setForm({ name: "", embeddingProviderId: "", embeddingModel: "text-embedding-3-small" });
      await load();
      setMsg({ text: t("kb.created"), kind: "ok" });
      onOpen(r.id);
    } catch (e) { setMsg({ text: (e as Error).message, kind: "err" }); }
  };

  const saveEdit = async () => {
    if (!editKb) return;
    await api.put(`/api/knowledge-bases/${editKb.id}`, {
      name: editKb.name,
      description: editKb.description,
      embeddingProviderId: editKb.embeddingProviderId,
      embeddingModel: editKb.embeddingModel,
      chunkSize: editKb.chunkSize,
      overlap: editKb.overlap
    });
    setEditKb(null);
    load();
  };

  const totalDocs = kbs.reduce((s, k) => s + (k.docs || 0), 0);
  const totalChunks = kbs.reduce((s, k) => s + (k.chunks || 0), 0);
  const fmtDate = (d: string) => new Date(d).toLocaleString(locale);

  return (
    <div>
      <div className="stats">
        <div className="stat"><div className="stat-text"><div className="stat-label">{t("kb.stat.kbs")}</div><div className="stat-value">{kbs.length}</div></div><div className="stat-icon"><Icon name="layers" size={22} /></div></div>
        <div className="stat"><div className="stat-text"><div className="stat-label">{t("kb.stat.docs")}</div><div className="stat-value">{totalDocs}</div></div><div className="stat-icon"><Icon name="file" size={22} /></div></div>
        <div className="stat"><div className="stat-text"><div className="stat-label">{t("kb.stat.chunks")}</div><div className="stat-value">{totalChunks}</div></div><div className="stat-icon"><Icon name="knowledge" size={22} /></div></div>
        <div className="stat"><div className="stat-text"><div className="stat-label">{t("kb.stat.providers")}</div><div className="stat-value">{llms.length}</div></div><div className="stat-icon"><Icon name="sparkles" size={22} /></div></div>
      </div>

      <div className="list-head">
        <div>
          <h4>{t("kb.title")}</h4>
          <p className="list-sub">{t("kb.subtitle")}</p>
        </div>
        <div className="list-head-actions">
          <button className="btn primary" onClick={() => setCreating(true)}><Icon name="plus" size={16} /> {t("kb.new")}</button>
        </div>
      </div>
      {msg.text && <div className={`alert ${msg.kind}`}><Icon name={msg.kind === "ok" ? "info" : "alert"} size={15} /><span>{msg.text}</span></div>}
      {kbs.length === 0 ? (
        <div className="empty"><div className="empty-icon"><Icon name="knowledge" size={22} /></div>{t("kb.empty")}</div>
      ) : (
        <div className="entity-grid">
          {kbs.map((kb) => {
            const embProvider = llms.find((l) => l.id === kb.embeddingProviderId);
            const sub = embProvider ? `${embProvider.name} · ${kb.embeddingModel ?? "—"}` : t("kb.noEmbedding");
            return (
              <div key={kb.id} className="entity-card" onClick={() => onOpen(kb.id)}>
                <div className="entity-card-head">
                  <div className="entity-card-icon"><Icon name="knowledge" size={18} /></div>
                  <div className="entity-card-title">
                    <div className="name" title={kb.name}>{kb.name}</div>
                    <div className="sub" title={sub}>{sub}</div>
                  </div>
                </div>
                <div className="entity-card-desc">{kb.description || t("kb.noDesc")}</div>
                <div className="entity-card-meta">
                  <span className="meta-pill"><Icon name="file" size={12} /> {t("kb.metaDocs", { n: kb.docs ?? 0 })}</span>
                  <span className="meta-pill"><Icon name="layers" size={12} /> {t("kb.metaChunks", { n: kb.chunks ?? 0 })}</span>
                  <span className="meta-pill">{fmtDate(kb.updatedAt)}</span>
                </div>
                <div className="entity-card-actions hover-actions">
                  <button className="btn soft small" onClick={(e) => { e.stopPropagation(); onOpen(kb.id); }}><Icon name="eye" size={13} /> {t("kb.manage")}</button>
                  <button className="btn ghost small" title={t("common.edit")} onClick={(e) => { e.stopPropagation(); setEditKb({ ...kb }); }}><Icon name="edit" size={13} /></button>
                  <span className="grow" />
                  <button className="btn danger-ghost small" title={t("common.delete")} onClick={async (e) => { e.stopPropagation(); await api.del(`/api/knowledge-bases/${kb.id}`); load(); }}><Icon name="trash" size={13} /></button>
                </div>
              </div>
            );
          })}
        </div>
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
                options={llms.filter((l) => l.type === "embedding").map((l) => ({ value: l.id, label: l.name }))}
              />
              <span className="hint">{t("kb.field.embedProviderHint")}</span>
            </div>
            <div className="field"><label>{t("kb.field.embedModel")}</label><input value={form.embeddingModel} onChange={(e) => setForm({ ...form, embeddingModel: e.target.value })} /></div>
          </div>
        </Modal>
      )}

      {editKb && (
        <Modal
          title={t("kb.editTitle")}
          onClose={() => setEditKb(null)}
          footer={<><button className="btn ghost" onClick={() => setEditKb(null)}>{t("common.cancel")}</button><button className="btn primary" onClick={saveEdit}>{t("common.save")}</button></>}
        >
          <div className="field"><label>{t("kb.field.name")}</label><input value={editKb.name} onChange={(e) => setEditKb({ ...editKb, name: e.target.value })} /></div>
          <div className="field"><label>{t("kb.field.desc")}</label><input value={editKb.description ?? ""} onChange={(e) => setEditKb({ ...editKb, description: e.target.value })} /></div>
        </Modal>
      )}
    </div>
  );
}
