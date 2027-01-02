// src/components/hibi/usePhotoGestures.ts — 写真アプリのような指の動き（2026-12-25、本人の希望）
//
//   ダブルタップ＝拡大・元に戻す／2本指＝拡大・縮小／拡大中のドラッグ＝位置を動かす
//   等倍のとき 横のドラッグ＝となりの写真、下へのドラッグ＝閉じる／1回タップ＝ボタンを隠す・出す
// 拡大中は、端まで来ても となりの写真へは送らない（2026-12-25、本人「拡大した後にドラッグすると次の写真になってしまう」）。元の大きさに戻してから送る。
// ダブルタップの2回目を離さずに引いたときも、拡大してそのまま動かす。
// 指について動く間は React を通さず、要素の transform を直接書きかえる（なめらかに動かすため）。
import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { zoomOf, type Handoff } from "./photoHandoff";
import { NO_ZOOM, doubleTap, fitSize, pageStep, panLimit, rubber, settle, zoomAt, type Size, type Zoom } from "../../domain/photoZoom";

const GAP = 16; // となりの写真との間
const SLOP = 10; // これより動いたらタップではない
const DOUBLE_MS = 300; // 1回目を離してから2回目が触れるまで
const DOUBLE_DIST = 50;
const ZOOMED = 1.01;
const EASE = "cubic-bezier(0.22, 0.8, 0.3, 1)";

type Mode = "pan" | "page" | "close" | "pinch" | null;
type Point = { x: number; y: number };

interface Options {
  index: number;
  count: number;
  /** 前の画面から渡された指・1回目のタップ（開いた時の1回だけ見る） */
  from?: Handoff;
  onStep: (d: -1 | 1) => void;
  onTap: () => void;
  onClose: () => void;
}

const dist = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);
const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

export const usePhotoGestures = ({ index, count, from: handoff, onStep, onTap, onClose }: Options) => {
  const layer = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLDivElement>(null);
  const imgs = useRef(new Map<number, HTMLImageElement>());
  const cb = useRef({ index, count, onStep, onTap, onClose });
  cb.current = { index, count, onStep, onTap, onClose };
  const g = useRef({
    zoom: NO_ZOOM as Zoom,
    mode: null as Mode,
    fingers: new Map<number, Point>(),
    /** 動かし始めたときの値 */
    from: { p: { x: 0, y: 0 }, zoom: NO_ZOOM as Zoom, page: 0, d: 1 },
    page: 0,
    drop: 0,
    v: { x: 0, y: 0 },
    last: { x: 0, y: 0, t: 0 },
    moved: false,
    /** ダブルタップの2回目で触っている。wasZoomed＝触ったとき拡大中だったか */
    second: false,
    wasZoomed: false,
    /** この時刻までは、拡大の動きに追いつくよう少しなめらかに描く */
    easeUntil: 0,
    tap: { x: 0, y: 0, t: 0 },
    timer: undefined as ReturnType<typeof setTimeout> | undefined,
  });

  const screen = (): Size => ({ w: layer.current?.clientWidth || 1, h: layer.current?.clientHeight || 1 });
  const fit = (): Size => {
    const img = imgs.current.get(cb.current.index);
    return fitSize({ w: img?.naturalWidth ?? 0, h: img?.naturalHeight ?? 0 }, screen());
  };
  /** 画面の真ん中を 0 にした位置 */
  const local = (e: { clientX: number; clientY: number }): Point => {
    const r = layer.current?.getBoundingClientRect();
    return { x: e.clientX - (r?.left ?? 0) - (r?.width ?? 0) / 2, y: e.clientY - (r?.top ?? 0) - (r?.height ?? 0) / 2 };
  };

  const drawPhoto = (ms = 0): void => {
    const img = imgs.current.get(cb.current.index);
    if (!img) return;
    const { zoom: z, drop } = g.current;
    const shrink = drop ? Math.max(0.75, 1 - drop / 1400) : 1;
    img.style.transition = ms ? `transform ${ms}ms ${EASE}` : "none";
    img.style.transform = `translate(${z.x}px, ${z.y + drop}px) scale(${z.s * shrink})`;
    if (back.current) {
      back.current.style.transition = ms ? `opacity ${ms}ms` : "none";
      back.current.style.opacity = String(Math.max(0.3, 1 - drop / 500));
    }
  };
  const drawStrip = (ms = 0): void => {
    if (!strip.current) return;
    strip.current.style.transition = ms ? `transform ${ms}ms ${EASE}` : "none";
    strip.current.style.transform = `translateX(calc(${-cb.current.index} * (100% + ${GAP}px) + ${g.current.page}px))`;
  };

  // 写真が変わったら、前の写真の拡大を戻して、横に送る
  const shown = useRef<number | null>(null);
  useLayoutEffect(() => {
    const first = shown.current === null;
    shown.current = index;
    g.current.zoom = NO_ZOOM;
    g.current.page = 0;
    g.current.drop = 0;
    for (const [k, img] of imgs.current) {
      if (k === index) continue;
      img.style.transition = first ? "none" : `transform 260ms ${EASE}`;
      img.style.transform = "none";
    }
    drawPhoto();
    drawStrip(first ? 0 : 260);
  }, [index]);

  // 前の画面でつまんだ指を、そのまま引きつぐ。写真は、いま見えている所から続ける
  useLayoutEffect(() => {
    const s = g.current;
    if (handoff?.tap) s.tap = { ...local({ clientX: handoff.tap.x, clientY: handoff.tap.y }), t: handoff.tap.t };
    if (!handoff?.fingers || !handoff.box) return;
    for (const f of handoff.fingers) {
      try {
        layer.current?.setPointerCapture(f.id);
        s.fingers.set(f.id, local({ clientX: f.x, clientY: f.y }));
      } catch {
        /* もう離れた指 */
      }
    }
    if (s.fingers.size < 2) return s.fingers.clear();
    s.moved = true;
    s.mode = "pinch";
    s.zoom = zoomOf(handoff.box, fitSize(handoff.box, screen()).w, screen());
    begin();
    drawPhoto();
    // 開いた時の1回だけ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 画面の向きが変わったら、はみ出した分を戻す
  useEffect(() => {
    const onResize = (): void => {
      g.current.zoom = settle(g.current.zoom, fit(), screen());
      drawPhoto();
      drawStrip();
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      clearTimeout(g.current.timer);
    };
  }, []);

  const animateTo = (z: Zoom, ms = 260): void => {
    g.current.zoom = z;
    g.current.easeUntil = performance.now() + ms;
    drawPhoto(ms);
  };

  /** 動いている途中で触ったら、いま見えている所で止めて続ける */
  const catchUp = (): void => {
    const s = g.current;
    const img = imgs.current.get(cb.current.index);
    if (img && !s.drop) {
      const m = new DOMMatrixReadOnly(getComputedStyle(img).transform);
      // 流れている途中なら、そこで止める。拡大・縮小の途中なら、行き先の大きさのまま続ける（途中の大きさだと拡大中と分からなくなる）
      if (Math.abs(m.a - s.zoom.s) < 0.01) {
        s.zoom = { s: s.zoom.s, x: m.e, y: m.f };
        drawPhoto();
      }
    }
    if (strip.current) {
      const m = new DOMMatrixReadOnly(getComputedStyle(strip.current).transform);
      s.page = m.e + cb.current.index * (screen().w + GAP);
      if (Math.abs(s.page) < 0.5) s.page = 0;
      drawStrip();
    }
  };

  const begin = (): void => {
    const s = g.current;
    const f = [...s.fingers.values()];
    s.from = { p: f.length > 1 ? mid(f[0], f[1]) : f[0], zoom: s.zoom, page: s.page, d: f.length > 1 ? Math.max(1, dist(f[0], f[1])) : 1 };
    s.last = { ...s.from.p, t: performance.now() };
    s.v = { x: 0, y: 0 };
  };

  const onPointerDown = (e: React.PointerEvent): void => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const s = g.current;
    if (s.fingers.size >= 2) return;
    try {
      layer.current?.setPointerCapture(e.pointerId);
    } catch {
      /* もう離れた指 */
    }
    if (s.fingers.size === 0) {
      s.moved = false;
      s.mode = null;
      catchUp();
      if (s.page) s.mode = "page"; // 送っている途中でつかんだ
    }
    const p = local(e);
    if (s.fingers.size === 0) {
      s.second = performance.now() - s.tap.t < DOUBLE_MS && dist(p, s.tap) < DOUBLE_DIST;
      s.wasZoomed = s.zoom.s > ZOOMED;
      if (s.second) {
        clearTimeout(s.timer);
        s.tap.t = 0;
      }
    }
    s.fingers.set(e.pointerId, p);
    if (s.fingers.size === 2) {
      // 送りかけ・閉じかけなら戻して、拡大に切りかえる
      s.moved = true;
      s.mode = "pinch";
      s.page = 0;
      s.drop = 0;
      drawStrip(120);
    }
    begin();
  };

  const onPointerMove = (e: React.PointerEvent): void => {
    const s = g.current;
    if (!s.fingers.has(e.pointerId)) return;
    s.fingers.set(e.pointerId, local(e));
    const f = [...s.fingers.values()];
    const { from } = s;
    const p = f.length > 1 ? mid(f[0], f[1]) : f[0];
    const now = performance.now();
    const dt = now - s.last.t;
    if (dt > 0) {
      const k = Math.min(1, dt / 40);
      s.v = { x: s.v.x * (1 - k) + ((p.x - s.last.x) / dt) * k, y: s.v.y * (1 - k) + ((p.y - s.last.y) / dt) * k };
      s.last = { ...p, t: now };
    }
    const dx = p.x - from.p.x;
    const dy = p.y - from.p.y;

    if (s.mode === "pinch") {
      if (f.length < 2) return;
      const z = zoomAt(from.zoom, from.zoom.s * (dist(f[0], f[1]) / from.d), from.p, Math.min(from.zoom.s, 1));
      s.zoom = { s: z.s, x: z.x + dx, y: z.y + dy };
      drawPhoto();
      return;
    }
    if (!s.moved) {
      if (Math.hypot(dx, dy) < SLOP) return;
      s.moved = true;
      clearTimeout(s.timer);
      if (s.mode === null) {
        const wide = Math.abs(dx) > Math.abs(dy);
        if (s.second && s.zoom.s <= ZOOMED) {
          // 2回目を離さずに引いた：拡大して、そのまま動かす
          animateTo(doubleTap(s.zoom, from.p, fit(), screen()));
          from.zoom = s.zoom;
          s.mode = "pan";
        } else if (s.zoom.s > ZOOMED) s.mode = "pan";
        else s.mode = !wide && dy > 0 ? "close" : "page";
      }
      from.p = p; // 動き出した所から数える（つかんだ瞬間に跳ねないように）
      return;
    }
    if (s.mode === "pan") {
      const lim = panLimit(s.zoom.s, fit(), screen());
      s.zoom = { s: s.zoom.s, x: rubber(from.zoom.x + dx, lim.w), y: rubber(from.zoom.y + dy, lim.h) };
      drawPhoto(now < s.easeUntil ? 120 : 0);
    } else if (s.mode === "page") {
      const next = from.page + dx;
      const end = next > 0 ? cb.current.index === 0 : cb.current.index === cb.current.count - 1;
      s.page = end ? rubber(next, 0) : next;
      drawStrip();
    } else if (s.mode === "close") {
      s.drop = Math.max(0, dy);
      drawPhoto();
    }
  };

  const onPointerUp = (e: React.PointerEvent): void => {
    const s = g.current;
    if (!s.fingers.delete(e.pointerId)) return;
    const cancelled = e.type === "pointercancel";
    if (s.fingers.size > 0) {
      // 2本のうち1本を離した：残りの指で位置を動かす
      s.mode = "pan";
      begin();
      return;
    }
    // 止めてから離したら、勢いはつけない
    const v = performance.now() - s.last.t > 80 ? { x: 0, y: 0 } : s.v;
    const mode = s.mode;
    s.mode = null;
    if (!s.moved && !cancelled) {
      const p = local(e);
      if (s.page) {
        s.page = 0;
        drawStrip(200);
      }
      clearTimeout(s.timer);
      if (s.second) animateTo(doubleTap(s.zoom, p, fit(), screen()));
      else {
        s.tap = { ...p, t: performance.now() };
        s.timer = setTimeout(() => cb.current.onTap(), DOUBLE_MS);
      }
      return;
    }
    if (mode === "page") {
      const step = cancelled ? 0 : pageStep(s.page, v.x, screen().w);
      const to = cb.current.index + step;
      if (step !== 0 && to >= 0 && to < cb.current.count) cb.current.onStep(step);
      else {
        s.page = 0;
        drawStrip(260);
      }
    } else if (mode === "close") {
      if (!cancelled && (s.drop > 110 || (v.y > 0.5 && s.drop > 30))) cb.current.onClose();
      else {
        s.drop = 0;
        drawPhoto(220);
      }
    } else if (s.second && s.wasZoomed && mode === "pan" && dist(local(e), s.tap) < 24) {
      // 元に戻すダブルタップで、指が少しすべっただけ
      animateTo(NO_ZOOM);
    } else {
      // はらった勢いの分だけ先へ流して、端で止める
      const z = s.zoom.s < 1.08 ? NO_ZOOM : { s: s.zoom.s, x: s.zoom.x + v.x * 160, y: s.zoom.y + v.y * 160 };
      animateTo(settle(z, fit(), screen(), s.from.p), Math.hypot(v.x, v.y) > 0.2 ? 420 : 240);
    }
  };

  // パソコンのホイール（React の onWheel だと画面側のスクロールを止められない）
  useEffect(() => {
    const el = layer.current;
    if (!el) return;
    const onWheel = (e: WheelEvent): void => {
      e.preventDefault();
      const at = local(e);
      g.current.zoom = settle(zoomAt(g.current.zoom, g.current.zoom.s * Math.exp(-e.deltaY * 0.002), at), fit(), screen(), at);
      drawPhoto();
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const imgRef = useCallback(
    (k: number) => (el: HTMLImageElement | null) => {
      if (el) imgs.current.set(k, el);
      else imgs.current.delete(k);
    },
    [],
  );
  /** 小さい写真から大きい写真に入れかわって縦横が変わったとき、はみ出した分を戻す */
  const onPhotoLoad = (k: number): void => {
    if (k !== cb.current.index) return;
    if (g.current.fingers.size > 0) return drawPhoto(); // つまんだまま開いた時、写真があとから出てくる
    g.current.zoom = settle(g.current.zoom, fit(), screen());
    drawPhoto();
  };

  return { layer, strip, back, imgRef, onPhotoLoad, gap: GAP, handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp } };
};
