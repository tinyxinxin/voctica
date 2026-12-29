/**
 * Text extraction for knowledge-base uploads. Everything runs in pure JS:
 * - txt / md / html: decode + strip tags
 * - docx: mammoth (no unzip binary required)
 * - pdf: pdf-parse v2 (bundled pdfjs, no pdftotext required)
 */
import mammoth from "mammoth";
import { PDFParse } from "pdf-parse";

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

async function extractPdf(buffer: Buffer): Promise<string> {
  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  try {
    const result = await parser.getText();
    const text = (result.text ?? "").trim();
    if (!text) throw new Error("PDF contains no extractable text (scanned image PDFs need OCR).");
    return text;
  } finally {
    await parser.destroy().catch(() => undefined);
  }
}

async function extractDocx(buffer: Buffer): Promise<string> {
  const result = await mammoth.extractRawText({ buffer });
  const text = (result.value ?? "").trim();
  if (!text) throw new Error("DOCX contains no extractable text.");
  return text;
}
