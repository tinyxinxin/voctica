import React, { useEffect, useState } from "react";
import { api } from "../api.js";
import { Icon } from "../components/Icon.js";
import { Modal } from "../components/Modal.js";
import { useI18n } from "../i18n.js";

/**
 * Avatar library — portrait cards that show the full standing figure.
 * Clicking a card opens the avatar detail page (#/avatars/:id) with uploads
 * and a live preview.
 */
export function Avatars({ onOpen }: { onOpen: (id: string) => void }) {
  const { t } = useI18n();
  const [items, setItems] = useState<any[]>([]);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);
  const [name, setName] = useState("");
  const [keyColor, setKeyColor] = useState("#00B140");
  const [msg, setMsg] = useState({ text: "", kind: "ok" as "ok" | "err" });

  const load = () => api.get("/api/avatars").then((r) => setItems(r.items));
  useEffect(() => { load(); }, []);

  const create = async () => {
    try {
      if (!name.trim()) throw new Error("Name is required");
      const r = await api.post("/api/avatars", { name: name.trim(), keyColor });
      setCreating(false); setName("");
      setMsg({ text: t("avatars.created"), kind: "ok" });
      await load();
      onOpen(r.id);
    } catch (e) { setMsg({ text: (e as Error).message, kind: "err" }); }
  };

  const saveEdit = async () => {
    if (!editing) return;
    await api.put(`/api/avatars/${editing.id}`, { name: editing.name, description: editing.description, keyColor: editing.keyColor });
    setEditing(null);
    load();
  };

  const dimText = (a: any) => (a ? `${a.width}×${a.height} · ${(a.durationMs / 1000).toFixed(1)}s` : t("avatars.notUploaded"));
  const ratio = (a: any) => {
    if (a.idle || a.talking) {
      const f = a.idle ?? a.talking;
      return `${f.width} × ${f.height}`;
    }
    return "";
  };

  return (
    <div>
      <div className="list-head">
        <div>
          <h4>{t("avatars.title")}</h4>
          <p className="list-sub">{t("avatars.subtitle")}</p>
        </div>
        <div className="list-head-actions">
          <button className="btn primary" onClick={() => { setCreating(true); setMsg({ text: "", kind: "ok" }); }}><Icon name="plus" size={16} /> {t("avatars.new")}</button>
        </div>
      </div>
      {msg.text && <div className={`alert ${msg.kind}`}><Icon name={msg.kind === "ok" ? "info" : "alert"} size={15} /><span>{msg.text}</span></div>}
      {items.length === 0 ? (
        <div className="empty"><div className="empty-icon"><Icon name="avatar" size={22} /></div>{t("avatars.empty")}</div>
      ) : (
        <div className="avatar-portrait-grid">
          {items.map((a) => (
            <div key={a.id} className="avatar-portrait-card" onClick={() => onOpen(a.id)}>
              <div className="ap-cover" style={{ background: a.keyColor ? `color-mix(in srgb, ${a.keyColor} 10%, var(--mk-N100))` : undefined }}>
                {a.coverUrl ? (
                  <img src={a.coverUrl} alt={a.name} />
                ) : (
                  <div className="ap-placeholder"><Icon name="avatar" size={40} /><span>{t("avatars.noCover")}</span></div>
                )}
                <span className="tag ok ap-badge"><span className="dot" />{t("avatars.ready")}</span>
              </div>
              <div className="ap-body">
                <div className="ap-name" title={a.name}>{a.name}</div>
                <div className="ap-dim">{ratio(a) || t("avatars.notUploaded")}</div>
                <div className="ap-meta">
                  <span><Icon name="video" size={12} /> {t("avatars.idleShort")}: {a.idle ? `${(a.idle.durationMs / 1000).toFixed(1)}s` : "—"}</span>
                  <span><Icon name="speaker" size={12} /> {t("avatars.talkingShort")}: {a.talking ? `${(a.talking.durationMs / 1000).toFixed(1)}s` : "—"}</span>
                </div>
                <div className="entity-card-actions hover-actions" onClick={(e) => e.stopPropagation()}>
                  <button className="btn soft small" onClick={() => onOpen(a.id)}><Icon name="upload" size={13} /> {t("avatars.uploadPreview")}</button>
                  <button className="btn ghost small" title={t("common.edit")} onClick={() => setEditing({ ...a })}><Icon name="edit" size={13} /></button>
                  <span className="grow" />
                  <button className="btn danger-ghost small" title={t("common.delete")} onClick={async () => { await api.del(`/api/avatars/${a.id}`); load(); }}><Icon name="trash" size={13} /></button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {creating && (
        <Modal
          title={t("avatars.create.title")}
          subtitle={t("avatars.create.subtitle")}
          onClose={() => setCreating(false)}
          footer={<><button className="btn ghost" onClick={() => setCreating(false)}>{t("common.cancel")}</button><button className="btn primary" onClick={create}>{t("common.create")}</button></>}
        >
          <div className="grid2">
            <div className="field"><label>{t("avatars.field.name")}</label><input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("avatars.namePlaceholder")} autoFocus /></div>
            <div className="field"><label>{t("avatars.field.bg")}</label><input type="color" value={keyColor} onChange={(e) => setKeyColor(e.target.value)} /></div>
          </div>
          <div className="alert info"><Icon name="info" size={15} /><span>{t("avatars.create.note")}</span></div>
        </Modal>
      )}

      {editing && (
        <Modal
          title={t("avatars.editTitle")}
          onClose={() => setEditing(null)}
          footer={<><button className="btn ghost" onClick={() => setEditing(null)}>{t("common.cancel")}</button><button className="btn primary" onClick={saveEdit}>{t("common.save")}</button></>}
        >
          <div className="grid2">
            <div className="field"><label>{t("avatars.field.name")}</label><input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} /></div>
            <div className="field"><label>{t("avatars.field.bg")}</label><input type="color" value={editing.keyColor ?? "#00B140"} onChange={(e) => setEditing({ ...editing, keyColor: e.target.value })} /></div>
          </div>
        </Modal>
      )}
    </div>
  );
}
