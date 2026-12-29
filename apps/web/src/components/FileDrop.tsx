import React, { useCallback, useRef, useState } from "react";
import { Icon, type IconName } from "./Icon.js";
import { useI18n } from "../i18n.js";

/**
 * Modern drag-and-drop upload control. Falls back to click-to-pick.
 * The native file input is hidden and covers the dropzone so keyboard users
 * can still activate it.
 */
export function FileDrop({
  accept,
  onFile,
  title,
  hint,
  icon = "upload",
  busy = false
}: {
  accept?: string;
  onFile: (file: File) => void;
  title: string;
  hint?: string;
  icon?: IconName;
  busy?: boolean;
}) {
  const [dragging, setDragging] = useState(false);
  const [name, setName] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const { t } = useI18n();

  const handle = useCallback(
    (file?: File | null) => {
      if (!file || busy) return;
      setName(file.name);
      onFile(file);
      if (inputRef.current) inputRef.current.value = "";
    },
    [busy, onFile]
  );

  return (
    <label
      className={`dropzone ${dragging ? "dragover" : ""} ${name ? "has-file" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        handle(e.dataTransfer.files?.[0]);
      }}
    >
      <input type="file" accept={accept} disabled={busy} onChange={(e) => handle(e.target.files?.[0])} />
      <span className="dz-icon">
        <Icon name={busy ? "loader" : icon} size={20} />
      </span>
      <span style={{ minWidth: 0 }}>
        <div className="dz-title">{busy ? t("common.uploading") : title}</div>
        <div className="dz-sub">{name ? t("common.selectedFile", { name }) : hint ?? t("common.dropHint")}</div>
      </span>
    </label>
  );
}
