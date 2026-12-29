import React, { useEffect, useRef, useState } from "react";
import { api } from "../api.js";

export function Avatars() {
  const [items, setItems] = useState<any[]>([]);
  const [name, setName] = useState("");
  const [keyColor, setKeyColor] = useState("#00B140");
  const [selected, setSelected] = useState<any>(null);
  const [msg, setMsg] = useState("");

  const load = () => api.get("/api/avatars").then((r) => setItems(r.items));
  useEffect(() => { load(); }, []);

  const create = async () => {
    try {
      if (!name) throw new Error("名称必填");
      const r = await api.post("/api/avatars", { name, keyColor });
      setName("");
      setMsg("已创建，请上传静止段与说话段视频（需同分辨率、绿/蓝背景）");
      const a = await api.get(`/api/avatars/${r.id}`);
      setSelected(a);
      load();
    } catch (e) { setMsg((e as Error).message); }
  };

  const upload = async (id: string, kind: string, file: File) => {
    const form = new FormData();
    form.append("kind", kind);
    form.append("file", file);
    try {
      const r = await api.upload(`/api/avatars/${id}/assets`, form);
      setMsg(r.errors?.length ? `失败：${r.errors.join("；")}` : `已保存 ${kind}`);
      const a = await api.get(`/api/avatars/${id}`);
      setSelected(a);
      load();
    } catch (e) { setMsg((e as Error).message); }
  };

  return (
    <div>
      <div className="card">
        <div className="card-head"><h3>新建形象</h3><span className="muted">绿幕或蓝幕 · 两段同分辨率视频</span></div>
        <div className="grid2">
          <div className="field"><label>形象名称</label><input value={name} onChange={(e) => setName(e.target.value)} placeholder="例如：客服小美" /></div>
          <div className="field"><label>背景色（绿/蓝幕）</label><input type="color" value={keyColor} onChange={(e) => setKeyColor(e.target.value)} /></div>
        </div>
        <button className="btn" onClick={create}>新建形象</button>
        {msg && <div className="muted" style={{ marginTop: 10 }}>{msg}</div>}
        <div className="divider" />
        <p className="muted" style={{ margin: 0 }}>
          要求：两段视频尺寸完全一致（宽×高）；建议 H.264 MP4；首帧对齐、同机位；静止段循环，说话段在 TTS 播放时循环。
        </p>
      </div>
      <div className="card">
        <div className="card-head"><h3>全部形象</h3><span className="muted">{items.length} 个</span></div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>封面</th><th>名称</th><th>背景色</th><th>静止段</th><th>说话段</th><th>操作</th></tr></thead>
            <tbody>
              {items.length === 0 && <tr><td colSpan={6}><div className="empty">还没有形象，先在上面创建一个，再上传两段视频。</div></td></tr>}
              {items.map((a) => (
                <tr key={a.id}>
                  <td>{a.coverUrl ? <img className="cover-thumb" src={a.coverUrl} alt="" /> : <span className="muted">-</span>}</td>
                  <td><strong>{a.name}</strong></td>
                  <td><span className="swatch" style={{ background: a.keyColor }} />{a.keyColor}</td>
                  <td className="muted">{a.idle ? `${a.idle.width}×${a.idle.height} · ${(a.idle.durationMs / 1000).toFixed(1)}s` : "未上传"}</td>
                  <td className="muted">{a.talking ? `${a.talking.width}×${a.talking.height} · ${(a.talking.durationMs / 1000).toFixed(1)}s` : "未上传"}</td>
                  <td className="actions">
                    <button className="btn ghost small" onClick={() => setSelected(a)}>上传/预览</button>
                    <button className="btn danger small" onClick={async () => { await api.del(`/api/avatars/${a.id}`); load(); if (selected?.id === a.id) setSelected(null); }}>删除</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {selected && <AvatarEditor avatar={selected} onUpload={upload} />}
    </div>
  );
}

function AvatarEditor({ avatar, onUpload }: { avatar: any; onUpload: (id: string, kind: string, file: File) => void }) {
  const [speaking, setSpeaking] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [playing, setPlaying] = useState(false);

  // Preview: draw the chosen video on a canvas (the real chroma key runs in the SDK)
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

  const dims = (a: any) => (a ? `${a.width}×${a.height} · ${(a.durationMs / 1000).toFixed(1)}s · ${Math.round(a.fps)}fps` : "未上传");

  return (
    <div className="card">
      <div className="card-head"><h3>{avatar.name} · 上传与预览</h3><span className="muted">原片预览 · 实时抠像由 SDK 完成</span></div>
      <div className="preview-box">
        <div style={{ flex: 1, minWidth: 260 }}>
          <div className="field"><label>静止段视频（idle，循环）</label><input type="file" accept="video/mp4,video/*" onChange={(e) => e.target.files?.[0] && onUpload(avatar.id, "idle", e.target.files[0])} /><span className="hint">{dims(avatar.idle)}</span></div>
          <div className="field"><label>说话段视频（talking）</label><input type="file" accept="video/mp4,video/*" onChange={(e) => e.target.files?.[0] && onUpload(avatar.id, "talking", e.target.files[0])} /><span className="hint">{dims(avatar.talking)}</span></div>
          <div className="field"><label>封面图</label><input type="file" accept="image/*" onChange={(e) => e.target.files?.[0] && onUpload(avatar.id, "cover", e.target.files[0])} /></div>
          <div className="row">
            <button className="btn ghost" disabled={!playing} onClick={() => setSpeaking(!speaking)}>{speaking ? "切换到静止段" : "切换到说话段"}</button>
            <span className="muted">两段尺寸不一致的上传会被拒绝</span>
          </div>
        </div>
        <canvas ref={canvasRef} className="preview-canvas" />
      </div>
    </div>
  );
}
