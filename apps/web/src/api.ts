async function req<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  const isForm = body instanceof FormData;
  const headers: Record<string, string> = {};
  if (body !== undefined && !isForm) headers["content-type"] = "application/json";
  const res = await fetch(path, {
    method,
    credentials: "include",
    headers,
    body: body === undefined ? undefined : isForm ? body : JSON.stringify(body)
  });
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { message: text };
  }
  if (!res.ok) throw new Error(data?.message ?? data?.error ?? `HTTP ${res.status}`);
  return data as T;
}

export const api = {
  get: <T = any>(path: string) => req<T>("GET", path),
  post: <T = any>(path: string, body?: unknown) => req<T>("POST", path, body),
  put: <T = any>(path: string, body?: unknown) => req<T>("PUT", path, body),
  del: <T = any>(path: string) => req<T>("DELETE", path),
  upload: <T = any>(path: string, form: FormData) => req<T>("POST", path, form)
};
