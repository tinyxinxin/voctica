import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * AES-256-GCM secret box. The master key comes from VOCTICA_MASTER_KEY (base64 or any
 * string, hashed to 32 bytes). Ciphertext format: v1:<iv_b64>:<tag_b64>:<data_b64>.
 */
export class SecretBox {
  private readonly key: Buffer;

  constructor(masterKey: string) {
    if (!masterKey || masterKey.length < 16) throw new Error("VOCTICA_MASTER_KEY must be at least 16 characters");
    this.key = createHash("sha256").update(masterKey).digest();
  }

  encrypt(plain: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.key, iv);
    const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `v1:${iv.toString("base64")}:${tag.toString("base64")}:${data.toString("base64")}`;
  }

  decrypt(payload: string): string {
    const parts = payload.split(":");
    if (parts.length !== 4 || parts[0] !== "v1") throw new Error("Unsupported secret format");
    const iv = Buffer.from(parts[1], "base64");
    const tag = Buffer.from(parts[2], "base64");
    const data = Buffer.from(parts[3], "base64");
    const decipher = createDecipheriv("aes-256-gcm", this.key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  }
}

/** Masks a secret for display: keeps the last 4 chars only. */
export function maskSecret(secret: string | null | undefined): string {
  if (!secret) return "";
  const tail = secret.slice(-4);
  return secret.length <= 4 ? "****" : `****${tail}`;
}

export function sha256Hex(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

export function newId(prefix = ""): string {
  const id = randomBytes(9).toString("base64url");
  return prefix ? `${prefix}_${id}` : id;
}
