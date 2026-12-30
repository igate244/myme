// src/utils/videoStream.ts — 動画を全部読まずに、少しずつ取りよせながら再生する（MYME と、家族用のアプリの両方）
//
// <video> には「/video-play/番号」というアドレスを渡す。取りに来たら Service Worker（sw.template.js）が
// 「何番の動画の、どこから」をこの画面に聞き、ここが答えた所（ドライブか、家族用のサーバー）から読んで渡す。
// ログインの印（トークン）はそのたびに画面から渡すので、アドレスだけ知っていても何も出ない。

export interface VideoFeed {
  size: number;
  /** from〜to（to は含まない）を読むための頼み方 */
  ask: (from: number, to: number) => Promise<{ url: string; headers: Record<string, string> }>;
  /** 1回に頼む大きさ */
  part: number;
}

/** はじめの1回は小さく（すぐ始まるように） */
const FIRST = 1024 * 1024;
const feeds = new Map<string, VideoFeed>();
/** 1度でも取りに来た番号 */
const asked = new Set<string>();
let listening = false;
let count = 0;

/** どこからどこまでを1回で渡すか。want は、向こうが欲しい終わり（決まっていなければ null） */
export const cutPart = (feed: Pick<VideoFeed, "size" | "part">, from: number, want: number | null): number => Math.min(feed.size, want ?? feed.size, from + (from === 0 ? Math.min(FIRST, feed.part) : feed.part));

const listen = (): void => {
  if (listening) return;
  listening = true;
  navigator.serviceWorker.addEventListener("message", (e: MessageEvent) => {
    const m = e.data as { type?: unknown; id?: unknown; from?: unknown; to?: unknown } | null;
    const port = e.ports[0];
    if (!m || m.type !== "video-part" || !port) return;
    const feed = feeds.get(String(m.id));
    if (feed) asked.add(String(m.id));
    const from = Number(m.from);
    if (!feed || !Number.isInteger(from) || from < 0) return port.postMessage(null);
    if (from >= feed.size) return port.postMessage({ size: feed.size });
    const to = cutPart(feed, from, typeof m.to === "number" ? m.to : null);
    feed.ask(from, to).then(
      (a) => port.postMessage({ ...a, to, size: feed.size }),
      (err: unknown) => {
        console.error(err);
        port.postMessage({ failed: true });
      },
    );
  });
  navigator.serviceWorker.startMessages?.();
};

/** 今の Service Worker が、動画を渡せる版か（前の版や、プライベートモードでは渡せない） */
const canStream = (): Promise<boolean> =>
  new Promise((ok) => {
    const sw = navigator.serviceWorker?.controller;
    if (!sw) return ok(false);
    const c = new MessageChannel();
    const timer = setTimeout(() => ok(false), 1200);
    c.port1.onmessage = () => {
      clearTimeout(timer);
      ok(true);
    };
    sw.postMessage({ type: "video-ready" }, [c.port2]);
  });

/** <video> に渡すアドレス。使えなければ null（全部読んでから再生する）。使い終わったら close */
export const openStream = async (feed: VideoFeed): Promise<{ url: string; /** ブラウザが、ここに取りに来たか */ asked: () => boolean; close: () => void } | null> => {
  if (!(await canStream().catch(() => false))) return null;
  listen();
  const id = `${Date.now().toString(36)}-${++count}`;
  feeds.set(id, feed);
  return { url: `/video-play/${id}`, asked: () => asked.has(id), close: () => void (feeds.delete(id), asked.delete(id)) };
};

/** 全部読む（少しずつ再生できない時） */
export const readWhole = async (feed: VideoFeed, onProgress: (rate: number) => void, going: () => boolean): Promise<Blob | null> => {
  const parts: Blob[] = [];
  for (let at = 0; at < feed.size; ) {
    if (!going()) return null;
    const to = Math.min(feed.size, at + feed.part);
    const { url, headers } = await feed.ask(at, to);
    const res = await fetch(url, { headers, cache: "no-store" });
    if (!res.ok) throw new Error(`動画を読めなかった (${res.status})`);
    parts.push(await res.blob());
    at = to;
    onProgress(at / feed.size);
  }
  return new Blob(parts, { type: "video/mp4" });
};
