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
      <h2>形象管理</h2>
      <div className="card">
        <div className="row">
          <div className="field" style={{ flex: 1 }}><label>形象名称</label><input value={name} onChange={(e) => setName(e.target.value)} placeholder="例如：客服小美" /></div>
          <div className="field" style={{ width: 160 }}><label>背景色（绿/蓝幕）</label><input type="color" value={keyColor} onChange={(e) => setKeyColor(e.target.value)} style={{ height: 38 }} /></div>
          <button className="btn" onClick={create}>新建形象</button>
        </div>
        {msg && <div className="muted">{msg}</div>}
        <p className="muted">要求：两段视频尺寸完全一致（宽×高）；建议 H.264 MP4；首帧对齐、同机位；静止段循环，说话段在 TTS 播放时循环。</p>
      </div>
      <div className="card">
        <table>
          <thead><tr><th>封面</th><th>名称</th><th>背景色</th><th>静止段</th><th>说话段</th><th></th></tr></thead>
          <tbody>
            {items.map((a) => (
              <tr key={a.id}>
                <td>{a.coverUrl ? <img src={a.coverUrl} alt="" style={{ width: 48, height: 64, objectFit: "cover", borderRadius: 6 }} /> : <span className="muted">-</span>}</td>
                <td>{a.name}</td>
                <td><span style={{ display: "inline-block", width: 16, height: 16, background: a.keyColor, borderRadius: 4 }} /> {a.keyColor}</td>
                <td className="muted">{a.idle ? `${a.idle.width}×${a.idle.height} · ${(a.idle.durationMs / 1000).toFixed(1)}s` : "未上传"}</td>
                <td className="muted">{a.talking ? `${a.talking.width}×${a.talking.height} · ${(a.talking.durationMs / 1000).toFixed(1)}s` : "未上传"}</td>
                <td>
                  <button className="btn ghost small" onClick={() => setSelected(a)}>上传/预览</button>{" "}
                  <button className="btn danger small" onClick={async () => { await api.del(`/api/avatars/${a.id}`); load(); if (selected?.id === a.id) setSelected(null); }}>删除</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {selected && <AvatarEditor avatar={selected} onUpload={upload} onRefresh={async () => setSelected(await api.get(`/api/avatars/${selected.id}`))} />}
    </div>
  );
}

function AvatarEditor({ avatar, onUpload, onRefresh }: { avatar: any; onUpload: (id: string, kind: string, file: File) => void; onRefresh: () => void }) {
  const [threshold, setThreshold] = useState(0.16);
  const [feather, setFeather] = useState(0.06);
  const [despill, setDespill] = useState(0.35);
  const [speaking, setSpeaking] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  // Preview: draw the chosen video on a canvas with a simple chroma key via 2D fallback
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

  return (
    <div className="card">
      <h3>{avatar.name} · 上传与预览</h3>
      <div className="grid2">
        <div className="field"><label>静止段视频（idle，循环）</label><input type="file" accept="video/mp4,video/*" onChange={(e) => e.target.files?.[0] && onUpload(avatar.id, "idle", e.target.files[0])} /></div>
        <div className="field"><label>说话段视频（talking）</label><input type="file" accept="video/mp4,video/*" onChange={(e) => e.target.files?.[0] && onUpload(avatar.id, "talking", e.target.files[0])} /></div>
        <div className="field"><label>封面图</label><input type="file" accept="image/*" onChange={(e) => e.target.files?.[0] && onUpload(avatar.id, "cover", e.target.files[0])} /></div>
      </div>
      <div className="row" style={{ marginBottom: 8 }}>
        <button className="btn" disabled={!playing} onClick={() => setSpeaking(!speaking)}>{speaking ? "切换到静止段" : "切换到说话段"}</button>
        <span className="muted">下方为原片预览（实时抠像由 SDK 完成）</span>
      </div>
      <canvas ref={canvasRef} style={{ width: 220, height: 390, background: "#e2e8f0", borderRadius: 10 }} />
    </div>
  );
}
