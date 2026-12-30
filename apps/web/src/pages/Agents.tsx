import React, { useEffect, useState } from "react";
import { api } from "../api.js";
import { Icon } from "../components/Icon.js";
import { useI18n } from "../i18n.js";

/**
 * Agents list — card grid only. Clicking a card navigates to the agent detail
 * page (#/agents/:id) where the full configuration form lives.
 */
export function Agents({ onOpen }: { onOpen: (id: string) => void }) {
  const { t, locale } = useI18n();
  const [items, setItems] = useState<any[]>([]);
  const [llms, setLlms] = useState<any[]>([]);
  const [avatars, setAvatars] = useState<any[]>([]);

  const load = () => api.get("/api/agents").then((r) => setItems(r.items));
  useEffect(() => {
    load();
    api.get("/api/llm-providers").then((r) => setLlms(r.items));
    api.get("/api/avatars").then((r) => setAvatars(r.items));
  }, []);

  const create = async () => {
    const r = await api.post("/api/agents", { name: t("agents.newName", { n: items.length + 1 }) });
    await load();
    onOpen(r.id);
  };

  const remove = async (a: any) => {
    await api.del(`/api/agents/${a.id}`);
    load();
  };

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
              <div key={a.id} className="entity-card" onClick={() => onOpen(a.id)}>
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
                  <button className="btn soft small" onClick={(e) => { e.stopPropagation(); onOpen(a.id); }}><Icon name="edit" size={13} /> {t("common.edit")}</button>
                  <span className="grow" />
                  <button className="btn danger-ghost small" title={t("common.delete")} onClick={(e) => { e.stopPropagation(); remove(a); }}><Icon name="trash" size={13} /></button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
