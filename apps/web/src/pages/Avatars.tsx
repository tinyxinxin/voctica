import React, { useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { Icon } from "../components/Icon.js";
import { FileDrop } from "../components/FileDrop.js";
import { Modal } from "../components/Modal.js";
import { useI18n } from "../i18n.js";

export function Avatars() {
  const { t } = useI18n();
  const [items, setItems] = useState<any[]>([]);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [keyColor, setKeyColor] = useState("#00B140");
  const [msg, setMsg] = useState({ text: "", kind: "ok" as "ok" | "err" });
  const [selected, setSelected] = useState<any>(null);

  const load = () => api.get("/api/avatars").then((r) => setItems(r.items));
  useEffect(() => { load(); }, []);

  const create = async () => {
    try {
      if (!name.trim()) throw new Error("Name is required");
      const r = await api.post("/api/avatars", { name: name.trim(), keyColor });
      setCreating(false); setName("");
      const a = await api.get(`/api/avatars/${r.id}`);
      setSelected(a);
      setMsg({ text: t("avatars.created"), kind: "ok" });
      load();
    } catch (e) { setMsg({ text: (e as Error).message, kind: "err" }); }
  };

  const refresh = async (id: string) => {
    const a = await api.get(`/api/avatars/${id}`);
    setSelected(a);
    load();
  };

  const dimText = (a: any) => (a ? `${a.width}×${a.height} · ${(a.durationMs / 1000).toFixed(1)}s` : t("avatars.notUploaded"));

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
        <div className="entity-grid">
          {items.map((a) => (
            <div key={a.id} className="entity-card" style={{ padding: 0, overflow: "hidden" }}>
              <div className="ac-cover" style={{ background: a.keyColor ? `${a.keyColor}22` : undefined, height: 148 }}>
                {a.coverUrl ? <img src={a.coverUrl} alt="" /> : <Icon name="avatar" size={36} />}
              </div>
              <div style={{ padding: "12px 16px 14px", display: "flex", flexDirection: "column", gap: 8 }}>
                <div className="entity-card-title">
                  <div className="name" title={a.name}>{a.name}</div>
                  <div className="sub">{t("avatars.idleLabel", { value: dimText(a.idle) })}</div>
                  <div className="sub">{t("avatars.talkingLabel", { value: dimText(a.talking) })}</div>
                </div>
                <div className="entity-card-actions hover-actions" style={{ paddingTop: 6 }}>
                  <button className="btn primary small" onClick={() => setSelected(a)}><Icon name="upload" size={13} /> {t("avatars.uploadPreview")}</button>
                  <span className="grow" />
                  <button className="btn danger-ghost small" title={t("common.delete")} onClick={async () => { await api.del(`/api/avatars/${a.id}`); load(); if (selected?.id === a.id) setSelected(null); }}><Icon name="trash" size={13} /></button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {selected && <AvatarEditor avatar={selected} onRefresh={() => refresh(selected.id)} />}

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
    </div>
  );
}

function AvatarEditor({ avatar, onRefresh }: { avatar: any; onRefresh: () => void }) {
  const { t } = useI18n();
  const [speaking, setSpeaking] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState({ text: "", kind: "ok" as "ok" | "err" });
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!avatar.idle && !avatar.talking) return;
    const v = document.createElement("video");
    v.muted = true; v.loop = true; v.playsInline = true; v.preload = "auto";
    v.src = speaking && avatar.talking?.url ? avatar.talking.url : avatar.idle?.url ?? avatar.talking?.url;
    let raf = 0;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    const draw = () => {
      if (ctx && canvas && v.readyState >= 2) {
        canvas.width = v.videoWidth || 360;
        canvas.height = v.videoHeight || 640;
        ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
      }
      raf = requestAnimationFrame(draw);
    };
    v.play().then(() => setPlaying(true)).catch(() => {});
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); v.pause(); };
  }, [avatar.idle?.url, avatar.talking?.url, speaking]);

  const upload = async (kind: string, file: File) => {
    setBusy(kind);
    const fd = new FormData();
    fd.append("kind", kind);
    fd.append("file", file);
    try {
      const r = await api.upload(`/api/avatars/${avatar.id}/assets`, fd);
      setMsg(r.errors?.length ? { text: r.errors.join("; "), kind: "err" } : { text: t("avatars.saved", { kind }), kind: "ok" });
      onRefresh();
    } catch (e) { setMsg({ text: (e as Error).message, kind: "err" }); }
    setBusy(null);
  };

  const dims = (a: any) => (a ? `${a.width}×${a.height} · ${(a.durationMs / 1000).toFixed(1)}s · ${Math.round(a.fps ?? 0)}fps` : t("avatars.notUploaded"));

  return (
    <div className="card">
      <div className="card-head">
        <div className="card-title">
          <span className="icon-badge"><Icon name="video" size={16} /></span>
          <div><h3>{t("avatars.editor.title", { name: avatar.name })}</h3><div className="card-sub">{t("avatars.editor.subtitle")}</div></div>
        </div>
      </div>
      {msg.text && <div className={`alert ${msg.kind}`}><Icon name={msg.kind === "ok" ? "checkCircle" : "alert"} size={15} /><span>{msg.text}</span></div>}
      <div className="preview-box">
        <div style={{ flex: 1, minWidth: 300 }}>
          <div className="field"><label>{t("avatars.field.idle")}</label>
            <FileDrop accept="video/mp4,video/*" icon="video" title={t("avatars.drop.idleTitle")} hint={t("avatars.drop.idleHint", { value: dims(avatar.idle) })} busy={busy === "idle"} onFile={(f) => upload("idle", f)} />
          </div>
          <div className="field"><label>{t("avatars.field.talking")}</label>
            <FileDrop accept="video/mp4,video/*" icon="video" title={t("avatars.drop.talkingTitle")} hint={t("avatars.drop.talkingHint", { value: dims(avatar.talking) })} busy={busy === "talking"} onFile={(f) => upload("talking", f)} />
          </div>
          <div className="field"><label>{t("avatars.field.cover")}</label>
            <FileDrop accept="image/*" icon="image" title={t("avatars.drop.coverTitle")} hint={t("avatars.drop.coverHint")} busy={busy === "cover"} onFile={(f) => upload("cover", f)} />
          </div>
          <div className="row" style={{ marginTop: 4 }}>
            <button className="btn ghost" disabled={!playing} onClick={() => setSpeaking(!speaking)}>
              <Icon name={speaking ? "play" : "speaker"} size={14} />
              {speaking ? t("avatars.switchToIdle") : t("avatars.switchToTalking")}
            </button>
            <span className="muted">{t("avatars.mismatchNote")}</span>
          </div>
        </div>
        <canvas ref={canvasRef} className="preview-canvas" />
      </div>
    </div>
  );
}
