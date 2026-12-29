export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string
  ) {
    super(message);
  }
}

export function badRequest(message: string, code = "bad_request"): HttpError {
  return new HttpError(400, code, message);
}

export function notFound(message = "not found"): HttpError {
  return new HttpError(404, "not_found", message);
}

/**
 * Basic SSRF guard for user-configured provider base URLs. Blocks cloud metadata
 * and link-local addresses. Private networks are allowed only when the deployment
 * explicitly enables local providers (needed for Ollama/vLLM on localhost).
 */
export function assertSafeProviderUrl(raw: string, allowPrivate: boolean): void {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw badRequest("invalid base_url");
  }
  if (!["http:", "https:"].includes(u.protocol)) throw badRequest("base_url must be http or https");
  const host = u.hostname.toLowerCase();
  const blocked = ["169.254.169.254", "metadata.google.internal", "metadata", "fd00:ec2::254"];
  if (blocked.includes(host)) throw badRequest("base_url points to a blocked metadata host");
  if (host === "localhost" || host === "127.0.0.1" || host === "::1" || host.startsWith("192.168.") || host.startsWith("10.") || host.startsWith("172.16.") || /^172\.(1[6-9]|2\d|3[01])\./.test(host)) {
    if (!allowPrivate) throw badRequest("private network base_url is disabled by VOCTICA_ALLOW_PRIVATE_PROVIDERS=false");
  }
}

export function safeJson(value: unknown): string {
  return JSON.stringify(value ?? null);
}

export function parseJson<T>(text: string | null | undefined, fallback: T): T {
  if (!text) return fallback;
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}
