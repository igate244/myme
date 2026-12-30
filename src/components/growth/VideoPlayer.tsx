// src/components/growth/VideoPlayer.tsx — 動画を1本。押すとその場で再生する
//
// 全部を読み終わるのを待たずに、少しずつ読みながら再生する（utils/videoStream）。
// それができない端末では全部読んでから、この端末で開けない形ならそう言う（黙って止まらないように）。
import React, { useEffect, useRef, useState } from "react";
import { openStream, readWhole } from "../../utils/videoStream";
import PlayMark from "./PlayMark";
import WorkThumb from "./WorkThumb";
import { usePhotoSource, type VideoSource } from "./growthParts";
import { TEXT_MAIN, TEXT_SUB, secondaryButtonStyle, soft } from "../uiStyles";

type State = { at: "still" } | { at: "wait"; rate?: number } | { at: "play"; url: string; whole: boolean; asked?: () => boolean } | { at: "bad"; why: string; /** 何度やっても同じ */ final?: boolean; elsewhere?: string | null };

/** 写真の場所に出す短い言葉を、1行に */
const whyOf = (s: string | undefined): string => (!s || /^写真(を|$)/.test(s) ? "動画を読めなかった" : s.replace(/\n/g, ""));
/** 少しずつの読み方で始まらない時に、全部読むほうへ切りかえるまでの長さ。取りに来ていれば、電波が遅いだけかもしれないので長く待つ */
const STUCK = 6_000;
const SLOW = 25_000;
const CANNOT = "この端末では再生できない形の動画だよ";

const VideoPlayer: React.FC<{ photo: string; /** 開いたらすぐ再生する */ play?: boolean }> = ({ photo, play }) => {
  const source = usePhotoSource();
  const [state, setState] = useState<State>({ at: "still" });
  const got = useRef<VideoSource | null>(null);
  const cleanup = useRef<Array<() => void>>([]);
  const alive = useRef(true);
  const shown = useRef(false);
  const loaded = useRef(false);

  useEffect(() => {
    alive.current = true;
    if (play) void start();
    return () => {
      alive.current = false;
      cleanup.current.forEach((f) => f());
      cleanup.current = [];
    };
    // 開いたときの1回だけ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const playBlob = (blob: Blob): void => {
    // 中身は同じでも「video/quicktime」と書いてあると、開かないブラウザがある
    const url = URL.createObjectURL(blob.type === "video/mp4" ? blob : new Blob([blob], { type: "video/mp4" }));
    cleanup.current.push(() => URL.revokeObjectURL(url));
    setState({ at: "play", url, whole: true });
  };
  const fail = (e: unknown): void => {
    console.error(e);
    if (alive.current) setState({ at: "bad", why: whyOf(source.why?.(e)), final: source.never?.(e), elsewhere: got.current?.elsewhere });
  };
  const start = async (): Promise<void> => {
    shown.current = false;
    setState({ at: "wait" });
    try {
      if (!source.video) throw new Error("動画の読み方がありません");
      const v = await source.video(photo);
      got.current = v;
      if (!alive.current) return;
      if (v.blob) return playBlob(v.blob);
      if (!v.feed) throw new Error("動画がありません");
      const s = await openStream(v.feed);
      if (s) cleanup.current.push(s.close);
      if (!alive.current) return;
      if (s) setState({ at: "play", url: s.url, whole: false, asked: s.asked });
      else await whole();
    } catch (e) {
      fail(e);
    }
  };
  /** 少しずつでは再生できなかった。全部読んでから、もう一度 */
  const whole = async (): Promise<void> => {
    const feed = got.current?.feed;
    if (!feed) return;
    setState({ at: "wait", rate: 0 });
    const blob = await readWhole(feed, (rate) => alive.current && setState({ at: "wait", rate }), () => alive.current);
    if (blob && alive.current) playBlob(blob);
  };
  const broken = (code: number | undefined): void => {
    if (state.at !== "play") return;
    if (state.whole || code === 3) setState({ at: "bad", why: CANNOT, elsewhere: got.current?.elsewhere });
    else if (shown.current) setState({ at: "bad", why: "途中で読めなくなった。電波のいい所で、もう一度ためしてね" });
    else whole().catch(fail);
  };
  // 少しずつの読み方が、動画では使えないブラウザがある。その時は全部読んでから
  useEffect(() => {
    if (state.at !== "play" || state.whole) return;
    loaded.current = false;
    const swap = (): void => {
      if (!loaded.current && alive.current) whole().catch(fail);
    };
    const quick = setTimeout(() => !state.asked?.() && swap(), STUCK);
    const late = setTimeout(swap, SLOW);
    return () => {
      clearTimeout(quick);
      clearTimeout(late);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  const quiet = (e: React.SyntheticEvent): void => e.stopPropagation(); // つまみを動かす指で、となりの作品へめくれないように

  if (state.at === "play") {
    return (
      <video
        src={state.url}
        controls
        autoPlay
        playsInline
        onTouchStart={quiet}
        onTouchEnd={quiet}
        onLoadedMetadata={() => (loaded.current = true)}
        onTimeUpdate={(e) => {
          // 音だけ鳴って絵が出ない（絵の形が分からない端末）
          if (e.currentTarget.currentTime > 0.5 && e.currentTarget.videoWidth === 0) setState({ at: "bad", why: CANNOT, elsewhere: got.current?.elsewhere });
        }}
        onPlaying={() => (shown.current = true)}
        onError={(e) => broken(e.currentTarget.error?.code)}
        style={{ display: "block", width: "100%", height: "100%", background: "#000", objectFit: "contain" }}
      />
    );
  }
  return (
    <span style={{ position: "relative", display: "block", width: "100%", height: "100%" }}>
      <WorkThumb photo={photo} fit="contain" style={{ background: "transparent", opacity: state.at === "still" ? 1 : state.at === "bad" ? 0.22 : 0.45 }} />
      {state.at === "still" && (
        <button type="button" aria-label="動画を再生する" onClick={() => void start()} style={{ position: "absolute", inset: 0, width: "100%", padding: 0, border: "none", background: "transparent" }}>
          <PlayMark size={64} />
        </button>
      )}
      {state.at !== "still" && (
        <span role="status" style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14, padding: 24, textAlign: "center", fontSize: "0.92rem", lineHeight: 1.7, color: state.at === "bad" ? TEXT_MAIN : TEXT_SUB }}>
          {state.at === "wait" ? (state.rate === undefined ? "読み込み中…" : `読み込み中 ${Math.round(state.rate * 100)}%`) : state.why}
          {state.at === "bad" && (
            <span style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
              {!state.final && (
                <button type="button" onClick={() => void start()} style={pill}>
                  もう一度
                </button>
              )}
              {state.elsewhere && (
                <a href={state.elsewhere} target="_blank" rel="noopener noreferrer" style={{ ...pill, textDecoration: "none" }}>
                  ドライブで見る
                </a>
              )}
            </span>
          )}
        </span>
      )}
    </span>
  );
};

const pill: React.CSSProperties = { ...secondaryButtonStyle, border: "none", ...soft, borderRadius: 999, padding: "10px 20px", fontSize: "0.88rem" };

export default VideoPlayer;
