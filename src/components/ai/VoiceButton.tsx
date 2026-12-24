// src/components/ai/VoiceButton.tsx — 「🎙 話して書く」：話した声を Gemini で日記の文章にする（2026-12-20）
import React, { useEffect, useRef, useState } from "react";
import { askGemini, blobToBase64, GeminiError } from "../../infrastructure/gemini";
import { voiceToDiaryAndTodos, type VoiceTodo } from "../../domain/aiDiary";
import { getTodayString } from "../../utils/dateUtils";
import { useGeminiKey } from "./useGeminiKey";
import { useGeminiWords } from "./useGeminiWords";
import { useGeminiStyle } from "./useGeminiStyle";
import { secondaryButtonStyle, ACCENT, DANGER_COLOR } from "../uiStyles";

/** 1回の録音の長さの上限（Gemini に一度に送れる大きさに収める） */
const MAX_SEC = 10 * 60;

const VoiceButton: React.FC<{
  onText: (text: string) => void;
  /** 「ToDoに入れて」と話した部分（2026-12-21）。あれば確かめてから入れる */
  onTodos?: (todos: VoiceTodo[]) => void;
  onError: (msg: string) => void;
  /** 下の道具の並び用（アイコン＋小さい字） */
  render?: (state: { phase: "idle" | "rec" | "busy"; sec: number; start: () => void; stop: () => void }) => React.ReactNode;
  /** キーが読めたら1回だけ自動で録音を始める */
  autoStart?: boolean;
}> = ({ onText, onTodos, onError, render, autoStart }) => {
  const { key } = useGeminiKey();
  const { all: words } = useGeminiWords();
  const { style: diaryStyle } = useGeminiStyle();
  const [phase, setPhase] = useState<"idle" | "rec" | "busy">("idle");
  const [sec, setSec] = useState(0);
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearInterval(timer.current);
      rec.current?.stream.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  const autoDone = useRef(false);
  const { loaded: keyLoaded } = useGeminiKey();
  useEffect(() => {
    if (!autoStart || autoDone.current || !keyLoaded) return;
    autoDone.current = true;
    void start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart, keyLoaded, key]);

  const stop = (): void => {
    if (timer.current) clearInterval(timer.current);
    rec.current?.stop();
  };

  const start = async (): Promise<void> => {
    if (!key) {
      onError("声で書くには、設定でGeminiのAPIキーを貼ってね");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "";
      const r = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      chunks.current = [];
      r.ondataavailable = (ev) => ev.data.size > 0 && chunks.current.push(ev.data);
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const type = (r.mimeType || "audio/webm").split(";")[0];
        const blob = new Blob(chunks.current, { type });
        setPhase("busy");
        void blobToBase64(blob)
          .then((b64) => voiceToDiaryAndTodos((parts, opts) => askGemini(key, parts, opts), b64, type, getTodayString(), words, diaryStyle))
          .then(({ diary, todos }) => {
            if (diary) onText(diary);
            if (todos.length > 0) onTodos?.(todos);
            if (!diary && todos.length === 0) onError("声を聞き取れなかった");
          })
          .catch((e: unknown) => {
            console.error(e);
            onError(e instanceof GeminiError ? e.message : "声を文章にできなかった");
          })
          .finally(() => setPhase("idle"));
      };
      rec.current = r;
      r.start();
      setSec(0);
      setPhase("rec");
      timer.current = setInterval(() => {
        setSec((s) => {
          if (s + 1 >= MAX_SEC) stop();
          return s + 1;
        });
      }, 1000);
    } catch (e) {
      console.error(e);
      onError("マイクが使えなかった。Chromeのサイトの設定でマイクを許可してね");
    }
  };

  if (render) return <>{render({ phase, sec, start: () => void start(), stop })}</>;
  const style: React.CSSProperties = { ...secondaryButtonStyle, padding: "8px 12px", fontSize: "0.85rem" };
  if (phase === "rec") {
    return (
      <button type="button" onClick={stop} style={{ ...style, color: DANGER_COLOR, borderColor: DANGER_COLOR }}>
        ■ 止める {Math.floor(sec / 60)}:{String(sec % 60).padStart(2, "0")}
      </button>
    );
  }
  return (
    <button type="button" onClick={() => void start()} disabled={phase === "busy"} style={{ ...style, color: phase === "busy" ? undefined : ACCENT }}>
      {phase === "busy" ? "文章にしています…" : "🎙 話して書く"}
    </button>
  );
};

export default VoiceButton;
