// src/family/api.ts — 家族用アプリの、サーバーとのやり取り（functions/family.js）。ドライブや Firestore には直接つながない
import { getIdToken } from "../infrastructure/firebaseClient";

/** status 0 は、電波が無い・途中で切れた */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(`${status} ${code}`);
  }
}

const call = async (path: string, init: { method?: string; json?: unknown; body?: Blob; wait?: number } = {}): Promise<Response> => {
  const token = await getIdToken().catch(() => null);
  if (!token) throw new ApiError(navigator.onLine === false ? 0 : 401, "login");
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), init.wait ?? 40_000);
  let res: Response;
  try {
    res = await fetch(`/api/${path}`, {
      method: init.method ?? "GET",
      headers: { Authorization: `Bearer ${token}`, ...(init.json !== undefined ? { "Content-Type": "application/json" } : init.body ? { "Content-Type": "application/octet-stream" } : {}) },
      ...(init.json !== undefined ? { body: JSON.stringify(init.json) } : init.body ? { body: init.body } : {}),
      signal: stop.signal,
      cache: "no-store",
    });
  } catch {
    throw new ApiError(0, "offline");
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) throw new ApiError(res.status, String(((await res.json().catch(() => null)) as { error?: unknown } | null)?.error ?? "failed"));
  return res;
};

/** 動画を少しずつ読むための頼み方（読むのは Service Worker。utils/videoStream） */
export const askFor = async (path: string): Promise<{ url: string; headers: Record<string, string> }> => {
  const token = await getIdToken().catch(() => null);
  if (!token) throw new ApiError(navigator.onLine === false ? 0 : 401, "login");
  return { url: `/api/${path}`, headers: { Authorization: `Bearer ${token}` } };
};

export const getJson = async <T>(path: string): Promise<T> => (await (await call(path)).json()) as T;
export const sendJson = async <T = { ok: true }>(method: "POST" | "PUT" | "DELETE", path: string, json: unknown = {}, wait?: number): Promise<T> => (await (await call(path, { method, json, ...(wait ? { wait } : {}) })).json()) as T;
export const getBlob = async (path: string): Promise<Blob> => (await call(path)).blob();
export const putBytes = async <T>(path: string, body: Blob): Promise<T> => (await (await call(path, { method: "PUT", body, wait: 58_000 })).json()) as T;
