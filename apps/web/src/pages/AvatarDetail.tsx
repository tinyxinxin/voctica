import React, { useEffect, useRef, useState } from "react";
import { api } from "../api.js";
import { Icon } from "../components/Icon.js";
import { FileDrop } from "../components/FileDrop.js";
import { useI18n } from "../i18n.js";

/**
 * Avatar detail page — upload idle/talking videos and cover, preview the raw
 * footage, and inspect the standing-figure proportions. #/avatars/:id
 */
export function AvatarDetail({ id, onBack }: { id: string; onBack: () => void }) {
  const { t } = useI18n();
  const [avatar, setAvatar] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [speaking, setSpeaking] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState({ text: "", kind: "ok" as "ok" | "err" });
  const [playing, setPlaying] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const load = async () => {
    const a = await api.get(`/api/avatars/${id}`).catch(() => null);
    setAvatar(a);
    setLoading(false);
  };
  useEffect(() => { setLoading(true); load(); }, [id]);

  useEffect(() => {
    if (!avatar || (!avatar.idle && !avatar.talking)) return;
    const v = document.createElement("video");
    v.muted = true; v.loop = true; v.playsInline = true; v.preload = "auto";
    v.src = speaking && avatar.talking?.url ? avatar.talking.url : avatar.idle?.url ?? avatar.talking?.url;
    let raf = 0;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    const draw = () => {
      if (ctx && canvas && v.readyState >= 2) {
        const w = v.videoWidth || 360;
        const h = v.videoHeight || 640;
        if (canvas.width !== w) canvas.width = w;
        if (canvas.height !== h) canvas.height = h;
        ctx.drawImage(v, 0, 0, w, h);
      }
      raf = requestAnimationFrame(draw);
    };
    v.play().then(() => setPlaying(true)).catch(() => {});
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); v.pause(); };
  }, [avatar?.idle?.url, avatar?.talking?.url, speaking]);

  const upload = async (kind: string, file: File) => {
    setBusy(kind);
    const fd = new FormData();
    fd.append("kind", kind);
    fd.append("file", file);
    try {
      const r = await api.upload(`/api/avatars/${id}/assets`, fd);
      setMsg(r.errors?.length ? { text: r.errors.join("; "), kind: "err" } : { text: t("avatars.saved", { kind }), kind: "ok" });
      await load();
    } catch (e) { setMsg({ text: (e as Error).message, kind: "err" }); }
    setBusy(null);
  };

  const dims = (a: any) => (a ? `${a.width}×${a.height} · ${(a.durationMs / 1000).toFixed(1)}s · ${Math.round(a.fps ?? 0)}fps` : t("avatars.notUploaded"));

  if (loading) return <div className="detail-loading"><div className="muted">{t("loading")}</div></div>;
  if (!avatar) {
    return (
      <div className="detail">
        <div className="detail-head">
          <button className="btn ghost small" onClick={onBack}><Icon name="chevronRight" size={14} className="flip-x" /> {t("common.back")}</button>
        </div>
        <div className="empty"><div className="empty-icon"><Icon name="avatar" size={22} /></div>{t("avatars.notFound")}</div>
      </div>
    );
  }

  const frame = avatar.idle ?? avatar.talking;
  const aspect = frame && frame.width && frame.height ? frame.width / frame.height : 9 / 16;

  return (
    <div className="detail">
      <div className="detail-head">
        <button className="btn ghost small" onClick={onBack}><Icon name="chevronRight" size={14} className="flip-x" /> {t("common.back")}</button>
        <div className="detail-title">
          <h3>{avatar.name}</h3>
          <span className="swatch" style={{ background: avatar.keyColor }} />
          <span className="muted">{avatar.keyColor}</span>
        </div>
      </div>
      {msg.text && <div className={`alert ${msg.kind}`}><Icon name={msg.kind === "ok" ? "checkCircle" : "alert"} size={15} /><span>{msg.text}</span></div>}

      <div className="avatar-detail">
        <div className="avatar-preview-pane">
          <div className="avatar-preview-frame" style={{ aspectRatio: String(aspect) }}>
            <canvas ref={canvasRef} />
            {!playing && !frame ? <div className="ap-placeholder"><Icon name="avatar" size={40} /><span>{t("avatars.noCover")}</span></div> : null}
          </div>
          <div className="row" style={{ marginTop: 12, justifyContent: "center" }}>
            <button className="btn ghost" disabled={!playing} onClick={() => setSpeaking(!speaking)}>
              <Icon name={speaking ? "play" : "speaker"} size={14} />
              {speaking ? t("avatars.switchToIdle") : t("avatars.switchToTalking")}
            </button>
          </div>
          <div className="muted" style={{ textAlign: "center", marginTop: 8 }}>{t("avatars.editor.subtitle")}</div>
        </div>

        <div className="avatar-upload-pane">
          <div className="card" style={{ marginBottom: 0 }}>
            <div className="card-head">
              <div className="card-title">
                <span className="icon-badge"><Icon name="video" size={16} /></span>
                <div><h3>{t("avatars.editor.title", { name: avatar.name })}</h3><div className="card-sub">{t("avatars.subtitle")}</div></div>
              </div>
            </div>
            <div className="field"><label>{t("avatars.field.idle")}</label>
              <FileDrop accept="video/mp4,video/*" icon="video" title={t("avatars.drop.idleTitle")} hint={t("avatars.drop.idleHint", { value: dims(avatar.idle) })} busy={busy === "idle"} onFile={(f) => upload("idle", f)} />
            </div>
            <div className="field"><label>{t("avatars.field.talking")}</label>
              <FileDrop accept="video/mp4,video/*" icon="video" title={t("avatars.drop.talkingTitle")} hint={t("avatars.drop.talkingHint", { value: dims(avatar.talking) })} busy={busy === "talking"} onFile={(f) => upload("talking", f)} />
            </div>
            <div className="field"><label>{t("avatars.field.cover")}</label>
              <FileDrop accept="image/*" icon="image" title={t("avatars.drop.coverTitle")} hint={t("avatars.drop.coverHint")} busy={busy === "cover"} onFile={(f) => upload("cover", f)} />
            </div>
            <div className="muted">{t("avatars.mismatchNote")}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
