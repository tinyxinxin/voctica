import { describe, expect, it } from "vitest";
import { SecretBox, maskSecret, sha256Hex } from "../src/crypto.js";
import { chunkText, cosine, searchChunks, buildContext } from "../src/rag/index.js";
import { splitSentences, type ChatDelta } from "../src/providers/types.js";

describe("crypto", () => {
  it("encrypts and decrypts round trip", () => {
    const box = new SecretBox("test-master-key-1234567890");
    const enc = box.encrypt("sk-secret-value-1234");
    expect(enc).not.toContain("sk-secret");
    expect(enc.startsWith("v1:")).toBe(true);
    expect(box.decrypt(enc)).toBe("sk-secret-value-1234");
  });

  it("fails to decrypt with a different key or tampered payload", () => {
    const box = new SecretBox("test-master-key-1234567890");
    const other = new SecretBox("another-master-key-0987654321");
    const enc = box.encrypt("hello");
    expect(() => other.decrypt(enc)).toThrow();
    const tampered = enc.slice(0, -4) + "AAAA";
    expect(() => box.decrypt(tampered)).toThrow();
  });

  it("masks secrets keeping only last 4 chars", () => {
    expect(maskSecret("sk-abcdefghijklmnop")).toBe("****mnop");
    expect(maskSecret("abc")).toBe("****");
    expect(maskSecret("")).toBe("");
  });

  it("hashes deterministically", () => {
    expect(sha256Hex("a")).toBe(sha256Hex("a"));
    expect(sha256Hex("a")).not.toBe(sha256Hex("b"));
  });
});

describe("chunking", () => {
  it("returns one chunk for short text", () => {
    expect(chunkText("hello world", 100, 10)).toEqual([{ ord: 0, content: "hello world" }]);
  });

  it("splits long text into overlapping chunks", () => {
    const text = "这是第一段。".repeat(200);
    const chunks = chunkText(text, 100, 20);
    expect(chunks.length).toBeGreaterThan(3);
    expect(chunks[0].ord).toBe(0);
    expect(chunks[1].ord).toBe(1);
    expect(chunks.every((c) => c.content.length <= 140)).toBe(true);
  });

  it("prefers paragraph boundaries", () => {
    const text = `${"a".repeat(50)}\n\n${"b".repeat(50)}\n\n${"c".repeat(50)}`;
    const chunks = chunkText(text, 80, 0);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks[0].content.startsWith("a")).toBe(true);
  });

  it("returns empty for blank text", () => {
    expect(chunkText("   \n\n  ", 100, 10)).toEqual([]);
  });
});

describe("retrieval math", () => {
  it("cosine similarity basics", () => {
    expect(cosine([1, 0], [1, 0])).toBeCloseTo(1);
    expect(cosine([1, 0], [0, 1])).toBeCloseTo(0);
    expect(cosine([1, 1], [-1, -1])).toBeCloseTo(-1);
    expect(cosine([], [])).toBe(0);
  });

  it("filters by threshold and sorts by score", () => {
    const rows = [
      { id: "a", docId: "d1", docName: "doc1", ord: 0, content: "near", embedding: [1, 0, 0] },
      { id: "b", docId: "d2", docName: "doc2", ord: 0, content: "orthogonal", embedding: [0, 1, 0] },
      { id: "c", docId: "d3", docName: "doc3", ord: 0, content: "kinda", embedding: [0.8, 0.6, 0] }
    ];
    const hits = searchChunks([1, 0, 0], rows, 5, 0.3);
    expect(hits.map((h) => h.chunkId)).toEqual(["a", "c"]);
    expect(hits[0].score).toBeCloseTo(1);
  });

  it("builds a context block respecting max chars", () => {
    const hits = Array.from({ length: 10 }, (_, i) => ({ chunkId: String(i), docId: "d", docName: `doc${i}`, ord: i, content: "x".repeat(100), score: 0.9 }));
    const ctx = buildContext(hits, 350);
    expect(ctx).toContain("[来源: doc0 #1]");
    expect(ctx.length).toBeLessThanOrEqual(420);
  });
});

describe("sentence splitting", () => {
  async function* gen(chunks: string[]): AsyncGenerator<ChatDelta> {
    for (const content of chunks) yield { content };
    yield { content: "", done: true };
  }

  it("emits sentences on Chinese and English punctuation", async () => {
    const out: string[] = [];
    for await (const seg of splitSentences(gen(["你好。", "今天天气不错！", "还有最后", "一句。"]))) out.push(seg.sentence);
    expect(out).toEqual(["你好。", "今天天气不错！", "还有最后一句。"]);
  });

  it("flushes remaining text without trailing punctuation", async () => {
    const out: string[] = [];
    for await (const seg of splitSentences(gen(["no punctuation ", "here"]))) out.push(seg.sentence);
    expect(out).toEqual(["no punctuation here"]);
  });

  it("keeps a suffix chunk split across boundaries", async () => {
    const out: string[] = [];
    for await (const seg of splitSentences(gen(["第一句。第二", "句还没有结束，", "继续。"]))) out.push(seg.sentence);
    expect(out).toEqual(["第一句。", "第二句还没有结束，继续。"]);
  });
});
