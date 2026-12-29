/**
 * Minimal text extraction without heavy dependencies for v0.1:
 * - txt/md/html: decode + strip tags
 * - pdf: if `pdf-parse` is available use it; otherwise return a clear error
 * - docx: unzip word/document.xml via `unzip -p` if available; otherwise clear error
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export async function extractText(buffer: Buffer, mime: string, filename: string): Promise<string> {
  const lower = filename.toLowerCase();
  if (mime.startsWith("text/") || lower.endsWith(".md") || lower.endsWith(".txt") || lower.endsWith(".markdown")) {
    return buffer.toString("utf8");
  }
  if (mime.includes("html") || lower.endsWith(".html") || lower.endsWith(".htm")) {
    return buffer
      .toString("utf8")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }
  if (mime.includes("pdf") || lower.endsWith(".pdf")) {
    return extractPdf(buffer);
  }
  if (mime.includes("officedocument.wordprocessingml") || lower.endsWith(".docx")) {
    return extractDocx(buffer);
  }
  throw new Error(`Unsupported file type for extraction: ${mime || filename}`);
}

function extractPdf(buffer: Buffer): string {
  const dir = mkdtempSync(join(tmpdir(), "voctica-pdf-"));
  const file = join(dir, "doc.pdf");
  try {
    writeFileSync(file, buffer);
    // pdftotext (poppler) if present; otherwise a very small built-in fallback.
    try {
      const out = execFileSync("pdftotext", ["-layout", "-enc", "UTF-8", file, "-"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
      if (out.trim()) return out;
    } catch {
      // fall through
    }
    return fallbackPdfText(buffer);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Extremely small PDF text fallback: extracts strings inside Tj/TJ operators. */
function fallbackPdfText(buffer: Buffer): string {
  const raw = buffer.toString("latin1");
  const out: string[] = [];
  const re = /\((?:\\.|[^\\()])*\)\s*Tj|\[(.*?)\]\s*TJ/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    const chunk = m[0].replace(/\\[()\\]/g, (x) => x[1]).replace(/[()]/g, " ");
    out.push(chunk);
  }
  const text = out.join(" ").replace(/\s+/g, " ").trim();
  if (!text) throw new Error("Could not extract text from PDF (no pdftotext installed and fallback found no text). Install poppler-utils or upload .md/.txt.");
  return text;
}

function extractDocx(buffer: Buffer): string {
  const dir = mkdtempSync(join(tmpdir(), "voctica-docx-"));
  const file = join(dir, "doc.docx");
  try {
    writeFileSync(file, buffer);
    try {
      const xml = execFileSync("unzip", ["-p", file, "word/document.xml"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
      return xml.replace(/<\/w:p>/g, "\n").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();
    } catch {
      throw new Error("Could not extract .docx (unzip not available). Convert to .md/.txt or install unzip.");
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
