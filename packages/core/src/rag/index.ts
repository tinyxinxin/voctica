/** Cosine similarity between two equal-length vectors. */
export function cosine(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  if (n === 0) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < n; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

export interface ChunkPiece {
  ord: number;
  content: string;
}

/**
 * Splits text into overlapping chunks. Tries to break on paragraph boundaries,
 * then sentence boundaries, then hard cuts at chunkSize.
 */
export function chunkText(text: string, chunkSize = 800, overlap = 120): ChunkPiece[] {
  const clean = text.replace(/\r\n/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!clean) return [];
  if (clean.length <= chunkSize) return [{ ord: 0, content: clean }];

  const pieces: ChunkPiece[] = [];
  let start = 0;
  let ord = 0;
  while (start < clean.length) {
    let end = Math.min(clean.length, start + chunkSize);
    if (end < clean.length) {
      const window = clean.slice(start, end);
      const para = window.lastIndexOf("\n\n");
      const sentence = Math.max(window.lastIndexOf("。"), window.lastIndexOf(". "), window.lastIndexOf("！"), window.lastIndexOf("？"));
      const cut = para > chunkSize * 0.5 ? para + 2 : sentence > chunkSize * 0.5 ? sentence + 1 : -1;
      if (cut > 0) end = start + cut;
    }
    const content = clean.slice(start, end).trim();
    if (content) pieces.push({ ord: ord++, content });
    if (end >= clean.length) break;
    start = Math.max(end - overlap, start + 1);
  }
  return pieces;
}

export interface SearchHit {
  chunkId: string;
  docId: string;
  docName: string;
  ord: number;
  content: string;
  score: number;
}

/** Retrieves top-k chunks by embedding similarity above a threshold. */
export function searchChunks(
  queryVec: number[],
  rows: Array<{ id: string; docId: string; docName: string; ord: number; content: string; embedding: number[] }>,
  topK = 5,
  threshold = 0.3
): SearchHit[] {
  return rows
    .map((r) => ({ ...r, score: cosine(queryVec, r.embedding) }))
    .filter((r) => r.score >= threshold)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
    .map((r) => ({ chunkId: r.id, docId: r.docId, docName: r.docName, ord: r.ord, content: r.content, score: r.score }));
}

/** Builds the RAG context block injected into the system prompt. */
export function buildContext(hits: SearchHit[], maxChars = 6000): string {
  const parts: string[] = [];
  let used = 0;
  for (const hit of hits) {
    const block = `[来源: ${hit.docName} #${hit.ord + 1}]\n${hit.content}`;
    if (used + block.length > maxChars) break;
    parts.push(block);
    used += block.length;
  }
  return parts.join("\n\n---\n\n");
}
