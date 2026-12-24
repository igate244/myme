// src/components/ai/useVoiceWriter.ts — 「話す」：話した声を Gemini で日記の文章にする（2026-12-20、2026-12-25 録音が消えない形に）
import { useEffect, useRef, useState } from "react";
import { askGemini, blobToBase64, GeminiError } from "../../infrastructure/gemini";
import { dropVoice, keepVoice, keptVoices, type KeptVoice } from "../../infrastructure/voiceKeep";
import { voiceToDiaryAndTodos, type VoiceTodo } from "../../domain/aiDiary";
import { getTodayString } from "../../utils/dateUtils";
import { newId } from "../../utils/id";
import { useGeminiKey } from "./useGeminiKey";
import { useGeminiWords } from "./useGeminiWords";
import { useGeminiStyle } from "./useGeminiStyle";

/** 1回の録音の長さの上限（Gemini に一度に送れる大きさに収める） */
const MAX_SEC = 10 * 60;

export interface VoiceWriter {
  phase: "idle" | "rec" | "busy";
  sec: number;
  start: () => void;
  stop: () => void;
  /** まだ文章になっていない録音 */
  kept: KeptVoice[];
  retry: (v: KeptVoice) => void;
  discard: (v: KeptVoice) => void;
}

export const useVoiceWriter = (opts: {
  onText: (text: string) => void;
  /** 「ToDoに入れて」と話した部分（2026-12-21）。確かめてから入れる */
  onTodos: (todos: VoiceTodo[]) => void;
  onError: (msg: string) => void;
  /** キーが読めたら1回だけ自動で録音を始める */
  autoStart?: boolean;
}): VoiceWriter => {
  const { key, loaded } = useGeminiKey();
  const { all: words } = useGeminiWords();
  const { style } = useGeminiStyle();
  const [phase, setPhase] = useState<VoiceWriter["phase"]>("idle");
  const [sec, setSec] = useState(0);
  const [kept, setKept] = useState<KeptVoice[]>([]);
  const now = useRef({ ...opts, key, words, style });
  now.current = { ...opts, key, words, style };
  const alive = useRef(true);
  const rec = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);

  const stop = (): void => {
    clearInterval(timer.current);
    if (rec.current?.state === "recording") rec.current.stop();
  };

  useEffect(() => {
    alive.current = true;
    void keptVoices().then((list) => alive.current && setKept(list), (e: unknown) => console.error(e));
    return () => {
      alive.current = false;
      stop(); // 録っている途中で閉じても、そこまでの分は取っておく
    };
  }, []);

  const forget = (id: string): void => {
    setKept((cur) => cur.filter((x) => x.id !== id));
    void dropVoice(id).catch((e: unknown) => console.error(e));
  };

  const write = async (v: KeptVoice): Promise<void> => {
    setPhase("busy");
    try {
      const { key: k, words: w, style: s } = now.current;
      const done = v.done ?? (await voiceToDiaryAndTodos((parts, o) => askGemini(k, parts, o), await blobToBase64(v.blob), v.type, v.date, w, s));
      if (!alive.current) {
        await keepVoice({ ...v, done });
        return;
      }
      if (!done.diary && done.todos.length === 0) {
        now.current.onError("声を聞き取れなかった。録音は残してあるよ");
        return;
      }
      if (done.diary) now.current.onText(done.diary);
      if (done.todos.length > 0) now.current.onTodos(done.todos);
      forget(v.id);
    } catch (e) {
      console.error(e);
      if (alive.current) now.current.onError(`${e instanceof GeminiError ? e.message : "声を文章にできなかった"}（録音は残してあるよ）`);
    } finally {
      if (alive.current) setPhase("idle");
    }
  };

  const start = async (): Promise<void> => {
    if (!now.current.key) {
      now.current.onError("声で書くには、設定でGeminiのAPIキーを貼ってね");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!alive.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const mime = "audio/webm;codecs=opus";
      const r = new MediaRecorder(stream, MediaRecorder.isTypeSupported(mime) ? { mimeType: mime } : undefined);
      const chunks: Blob[] = [];
      const from = Date.now();
      const date = getTodayString();
      r.ondataavailable = (ev) => ev.data.size > 0 && chunks.push(ev.data);
      r.onstop = () => {
        clearInterval(timer.current);
        stream.getTracks().forEach((t) => t.stop());
        const type = (r.mimeType || "audio/webm").split(";")[0];
        const v: KeptVoice = { id: newId(), date, sec: Math.round((Date.now() - from) / 1000), type, blob: new Blob(chunks, { type }), createdAt: from };
        if (alive.current) {
          setKept((cur) => [...cur, v]);
          setPhase("busy");
        }
        void keepVoice(v)
          .catch((e: unknown) => console.error("録音を端末に置けなかった", e))
          .then(() => (alive.current ? write(v) : undefined));
      };
      rec.current = r;
      r.start();
      setSec(0);
      setPhase("rec");
      timer.current = setInterval(() => {
        const s = Math.floor((Date.now() - from) / 1000);
        setSec(s);
        if (s >= MAX_SEC) stop();
      }, 500);
    } catch (e) {
      console.error(e);
      now.current.onError("マイクが使えなかった。Chromeのサイトの設定でマイクを許可してね");
    }
  };

  const autoDone = useRef(false);
  useEffect(() => {
    if (!opts.autoStart || autoDone.current || !loaded) return;
    autoDone.current = true;
    void start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opts.autoStart, loaded]);

  return { phase, sec, start: () => void start(), stop, kept, retry: (v) => void write(v), discard: (v) => forget(v.id) };
};
