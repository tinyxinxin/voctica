import React, { useEffect, useState } from "react";
import { api } from "../api.js";
import { Icon } from "../components/Icon.js";
import { useI18n } from "../i18n.js";
import { Select } from "../components/Select.js";

/**
 * Agent detail page — full configuration of one agent. Reached from the card
 * grid via #/agents/:id. Contains the form, embed snippet and a chat test.
 */
export function AgentDetail({ id, onBack }: { id: string; onBack: () => void }) {
  const { t, locale } = useI18n();
  const [agent, setAgent] = useState<any | null>(null);
  const [llms, setLlms] = useState<any[]>([]);
  const [voices, setVoices] = useState<any[]>([]);
  const [avatars, setAvatars] = useState<any[]>([]);
  const [kbs, setKbs] = useState<any[]>([]);
  const [msg, setMsg] = useState({ text: "", kind: "ok" as "ok" | "err" });
  const [embedKey, setEmbedKey] = useState("");
  const [testText, setTestText] = useState("");
  const [testOut, setTestOut] = useState("");
  const [testing, setTesting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      api.get(`/api/agents/${id}`).catch(() => null),
      api.get("/api/llm-providers"),
      api.get("/api/voice-providers"),
      api.get("/api/avatars"),
      api.get("/api/knowledge-bases")
    ]).then(([a, l, v, av, k]) => {
      setAgent(a ? { ...a, kbIds: a.kbIds ?? [] } : null);
      setLlms(l.items);
      setVoices(v.items);
      setAvatars(av.items);
      setKbs(k.items);
      setLoading(false);
    });
  }, [id]);

  useEffect(() => { setTestText(t("agents.testDefault")); }, [locale]);

  const patch = (p: Partial<any>) => setAgent((a: any) => ({ ...a, ...p }));

  const save = async (publish = false) => {
    if (!agent) return;
    try {
      await api.put(`/api/agents/${agent.id}`, agent);
      if (publish) await api.post(`/api/agents/${agent.id}/publish`);
      setMsg({ text: publish ? t("agents.savedPublished") : t("agents.saved"), kind: "ok" });
      const fresh = await api.get(`/api/agents/${agent.id}`).catch(() => null);
      if (fresh) setAgent({ ...fresh, kbIds: fresh.kbIds ?? [] });
    } catch (e) { setMsg({ text: (e as Error).message, kind: "err" }); }
  };

  const makeKey = async () => {
    try {
      const r = await api.post(`/api/agents/${id}/keys`, {});
      setEmbedKey(r.key);
      setMsg({ text: t("agents.keyGenerated"), kind: "ok" });
    } catch (e) { setMsg({ text: (e as Error).message, kind: "err" }); }
  };

  const testChat = async () => {
    setTesting(true);
    setTestOut("…");
    try {
      const r = await api.post(`/api/agents/${id}/test-chat`, { text: testText });
      if (r.error) setTestOut(t("agents.testError", { error: r.error }));
      else {
        const cites = (r.citations ?? []).map((c: any) => c.docName).join(", ") || t("agents.citationsNone");
        const reasoning = r.reasoning ? `【${t("agents.reasoningTitle")}】\n${r.reasoning}\n\n` : "";
        setTestOut(`${reasoning}${r.text}\n\n${t("agents.testResult", { ms: r.tookMs, citations: cites })}`);
      }
    } catch (e) { setTestOut((e as Error).message); }
    setTesting(false);
  };

  const ttsList = voices.filter((v) => v.kind === "tts");
  const asrList = voices.filter((v) => v.kind === "asr");
  const embedCode = `<script src="${location.origin}/sdk/voctica.iife.js"></script>\n<script>\n  const dh = new Voctica.Voctica({\n    agentKey: "${embedKey || "voc_..."}",\n    baseUrl: "${location.origin}"\n  });\n  dh.start();\n</script>`;
  const copyEmbed = async () => { try { await navigator.clipboard.writeText(embedCode); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch {} };

  if (loading) return <div className="detail-loading"><div className="muted">{t("loading")}</div></div>;
  if (!agent) {
    return (
      <div className="detail">
        <div className="detail-head">
          <button className="btn ghost small" onClick={onBack}><Icon name="chevronRight" size={14} className="flip-x" /> {t("common.back")}</button>
        </div>
        <div className="empty"><div className="empty-icon"><Icon name="agent" size={22} /></div>{t("agents.notFound")}</div>
      </div>
    );
  }

  return (
    <div className="detail">
      <div className="detail-head">
        <button className="btn ghost small" onClick={onBack}><Icon name="chevronRight" size={14} className="flip-x" /> {t("common.back")}</button>
        <div className="detail-title">
          <h3>{agent.name}</h3>
          <span className={`tag ${agent.status === "published" ? "ok" : ""}`}><span className="dot" />{agent.status === "published" ? t("agents.statusPublished") : t("agents.statusDraft")}</span>
          {agent.updatedAt ? <span className="muted">{t("agents.updatedAt", { date: new Date(agent.updatedAt).toLocaleString(locale) })}</span> : null}
        </div>
        <div className="row">
          <button className="btn ghost small" onClick={makeKey}><Icon name="key" size={14} /> {t("agents.genKey")}</button>
          <button className="btn ghost small" onClick={() => save(false)}><Icon name="check" size={14} /> {t("agents.save")}</button>
          <button className="btn primary small" onClick={() => save(true)}><Icon name="sparkles" size={14} /> {t("agents.savePublish")}</button>
        </div>
      </div>
      {msg.text && <div className={`alert ${msg.kind}`}><Icon name={msg.kind === "ok" ? "checkCircle" : "alert"} size={15} /><span>{msg.text}</span></div>}

      <div className="card">
        <div className="card-head">
          <div className="card-title">
            <span className="icon-badge"><Icon name="agent" size={16} /></span>
            <div><h3>{t("agents.basicTitle")}</h3><div className="card-sub">{t("agents.basicSubtitle")}</div></div>
          </div>
        </div>
        <div className="grid2">
          <div className="field"><label>{t("agents.field.name")}</label><input value={agent.name ?? ""} onChange={(e) => patch({ name: e.target.value })} /></div>
          <div className="field"><label>{t("agents.field.llm")}</label>
            <Select
              value={agent.llmProviderId ?? null}
              onChange={(v) => patch({ llmProviderId: v || null })}
              placeholder={t("common.pleaseSelect")}
              nullable
              emptyOptionLabel={t("common.pleaseSelect")}
              options={llms.filter((l) => l.type !== "embedding").map((l) => ({ value: l.id, label: l.name }))}
            />
          </div>
          <div className="field"><label>{t("agents.field.model")}</label><input value={agent.model ?? ""} onChange={(e) => patch({ model: e.target.value })} placeholder={t("agents.field.modelPlaceholder")} /></div>
          <div className="field"><label>{t("agents.field.temperature")}</label><input type="number" step="0.1" value={agent.temperature ?? 0.3} onChange={(e) => patch({ temperature: Number(e.target.value) })} /></div>
          <div className="field" style={{ gridColumn: "1 / -1" }}><label>{t("agents.field.systemPrompt")}</label><textarea value={agent.systemPrompt ?? ""} onChange={(e) => patch({ systemPrompt: e.target.value })} placeholder={t("agents.field.systemPromptPlaceholder")} /></div>
          <div className="field"><label>{t("agents.field.knowledge")}</label>
            <Select
              multiple
              value={agent.kbIds ?? []}
              onChange={(v) => patch({ kbIds: v as string[] })}
              placeholder={t("agents.field.kbHint")}
              options={kbs.map((kb) => ({ value: kb.id, label: t("agents.field.kbOption", { name: kb.name, chunks: kb.chunks }) }))}
            />
            <span className="hint">{t("agents.field.kbHint")}</span>
          </div>
          <div className="field"><label>{t("agents.field.avatar")}</label>
            <Select
              value={agent.avatarId ?? null}
              onChange={(v) => patch({ avatarId: v || null })}
              placeholder={t("common.none")}
              nullable
              emptyOptionLabel={t("common.none")}
              options={avatars.map((a) => ({ value: a.id, label: a.name }))}
            />
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <div className="card-title">
            <span className="icon-badge"><Icon name="speaker" size={16} /></span>
            <div><h3>{t("agents.voiceTitle")}</h3><div className="card-sub">{t("agents.voiceSubtitle")}</div></div>
          </div>
        </div>
        <div className="grid2">
          <div className="field"><label>{t("agents.field.tts")}</label>
            <Select
              value={agent.ttsProviderId ?? null}
              onChange={(v) => patch({ ttsProviderId: v || null })}
              placeholder={t("agents.field.ttsNone")}
              nullable
              emptyOptionLabel={t("agents.field.ttsNone")}
              options={ttsList.map((v) => ({ value: v.id, label: v.name }))}
            />
          </div>
          <div className="field"><label>{t("agents.field.ttsVoice")}</label><input value={agent.ttsVoice ?? ""} onChange={(e) => patch({ ttsVoice: e.target.value })} placeholder={t("agents.field.ttsVoicePlaceholder")} /></div>
          <div className="field"><label>{t("agents.field.asr")}</label>
            <Select
              value={agent.asrProviderId ?? null}
              onChange={(v) => patch({ asrProviderId: v || null })}
              placeholder={t("common.none")}
              nullable
              emptyOptionLabel={t("common.none")}
              options={asrList.map((v) => ({ value: v.id, label: v.name }))}
            />
          </div>
          <div className="field"><label>{t("agents.field.asrLang")}</label><input value={agent.asrLanguage ?? "zh"} onChange={(e) => patch({ asrLanguage: e.target.value })} /></div>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <div className="card-title">
            <span className="icon-badge"><Icon name="wand" size={16} /></span>
            <div><h3>{t("agents.dialogTitle")}</h3><div className="card-sub">{t("agents.dialogSubtitle")}</div></div>
          </div>
        </div>
        <div className="grid2">
          <div className="field" style={{ gridColumn: "1 / -1" }}><label>{t("agents.field.greeting")}</label><input value={agent.greeting ?? ""} onChange={(e) => patch({ greeting: e.target.value })} placeholder={t("agents.field.greetingPlaceholder")} /></div>
          <div className="field" style={{ gridColumn: "1 / -1" }}><label>{t("agents.field.fallback")}</label><input value={agent.fallbackText ?? ""} onChange={(e) => patch({ fallbackText: e.target.value })} /></div>
          <div className="field"><label>{t("agents.field.topK")}</label><input type="number" value={agent.topK ?? 5} onChange={(e) => patch({ topK: Number(e.target.value) })} /></div>
          <div className="field"><label>{t("agents.field.threshold")}</label><input type="number" step="0.05" value={agent.scoreThreshold ?? 0.3} onChange={(e) => patch({ scoreThreshold: Number(e.target.value) })} /></div>
          <div className="field"><label>{t("agents.field.maxTurns")}</label><input type="number" value={agent.maxTurns ?? 8} onChange={(e) => patch({ maxTurns: Number(e.target.value) })} /></div>
          <div className="field"><label>{t("agents.field.maxTokens")}</label><input type="number" value={agent.maxTokens ?? 800} onChange={(e) => patch({ maxTokens: Number(e.target.value) })} /></div>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <div className="card-title">
            <span className="icon-badge"><Icon name="link" size={16} /></span>
            <div><h3>{t("agents.pageTitle")}</h3><div className="card-sub">{t("agents.pageSubtitle")}</div></div>
          </div>
        </div>
        <div className="alert info" style={{ wordBreak: "break-all" }}>
          <Icon name="external" size={15} />
          <span>{t("agents.standalone")}<a href={`${location.origin}/chat/${agent.id}`} target="_blank" rel="noreferrer"><code>{location.origin}/chat/{agent.id}</code></a></span>
        </div>
        <div className="grid2">
          <div className="field"><label>{t("agents.field.pageTitle")}</label><input value={agent.pageTitle ?? ""} onChange={(e) => patch({ pageTitle: e.target.value })} placeholder={agent.name} /></div>
          <div className="field"><label>{t("agents.field.pageLogo")}</label><input value={agent.pageLogo ?? ""} onChange={(e) => patch({ pageLogo: e.target.value })} placeholder="https://…/logo.png" /></div>
        </div>
        <div className="grid2">
          <div className="field"><label>{t("agents.field.inputMode")}</label>
            <Select
              value={agent.inputMode ?? "both"}
              onChange={(v) => patch({ inputMode: v ?? "both" })}
              options={[
                { value: "voice", label: t("agents.inputMode.voice") },
                { value: "text", label: t("agents.inputMode.text") },
                { value: "both", label: t("agents.inputMode.both") }
              ]}
            />
            <span className="hint">{t("agents.inputMode.hint")}</span>
          </div>
          <div className="field"><label>{t("agents.field.avatarPosition")}</label>
            <Select
              value={agent.avatarPosition ?? "center"}
              onChange={(v) => patch({ avatarPosition: v ?? "center" })}
              options={[
                { value: "top", label: t("agents.pos.top") },
                { value: "center", label: t("agents.pos.center") },
                { value: "bottom", label: t("agents.pos.bottom") }
              ]}
            />
          </div>
          <div className="field"><label>{t("agents.field.showText")}</label>
            <Select
              value={agent.showText === false ? "off" : "on"}
              onChange={(v) => patch({ showText: v !== "off" })}
              options={[{ value: "on", label: t("common.yes") }, { value: "off", label: t("common.no") }]}
            />
            <span className="hint">{t("agents.showText.hint")}</span>
          </div>
          <div className="field"><label>{t("agents.field.textPosition")}</label>
            <Select
              value={agent.textPosition ?? "bottom"}
              onChange={(v) => patch({ textPosition: v ?? "bottom" })}
              disabled={agent.showText === false}
              options={[
                { value: "top", label: t("agents.pos.top") },
                { value: "bottom", label: t("agents.pos.bottom") }
              ]}
            />
          </div>
          <div className="field"><label>{t("agents.field.thinkingMode")}</label>
            <Select
              value={agent.thinkingMode ? "on" : "off"}
              onChange={(v) => patch({ thinkingMode: v === "on" })}
              options={[{ value: "off", label: t("common.no") }, { value: "on", label: t("common.yes") }]}
            />
            <span className="hint">{t("agents.thinkingMode.hint")}</span>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <div className="card-title">
            <span className="icon-badge"><Icon name="link" size={16} /></span>
            <div><h3>{t("agents.embedTitle")}</h3><div className="card-sub">{t("agents.embedSubtitle")}</div></div>
          </div>
          <div className="row">
            <button className="btn ghost small" onClick={makeKey}><Icon name="key" size={14} /> {t("agents.genKey")}</button>
            <button className="btn ghost small" onClick={copyEmbed}><Icon name={copied ? "check" : "copy"} size={14} /> {copied ? t("agents.copied") : t("agents.copy")}</button>
          </div>
        </div>
        <pre>{embedCode}</pre>
        {embedKey && (
          <div className="alert ok" style={{ marginTop: 12 }}>
            <Icon name="checkCircle" size={15} />
            <span>{t("agents.standalone")}<code>{location.origin}/embed/{embedKey}</code></span>
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-head">
          <div className="card-title">
            <span className="icon-badge"><Icon name="sparkles" size={16} /></span>
            <div><h3>{t("agents.testTitle")}</h3><div className="card-sub">{t("agents.testSubtitle")}</div></div>
          </div>
        </div>
        <div className="row" style={{ marginBottom: 12 }}>
          <input className="input" style={{ flex: 1, minWidth: 220 }} value={testText} onChange={(e) => setTestText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && testChat()} />
          <button className="btn primary" onClick={testChat} disabled={testing}>{testing ? t("agents.sending") : <><Icon name="sparkles" size={14} /> {t("agents.send")}</>}</button>
        </div>
        <pre>{testOut || t("agents.testOutputPlaceholder")}</pre>
      </div>
    </div>
  );
}
