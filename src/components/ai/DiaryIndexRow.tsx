// src/components/ai/DiaryIndexRow.tsx — 過去の日記の要約（索引）をまとめて作る（設定の Gemini の中、2026-12-20 夜）
// 本人のキーで費用がかかるので、自動では走らせない。押す前に件数と費用の目安を見せる。軽いモデルが使えないときは止める。
// 途中で止めても、作った分は残り、次は残りから続く。
import React, { useEffect, useRef, useState } from "react";
import { chunkEntries, estimateIndexYen, indexEntries, needsIndex, type DiaryIndex } from "../../domain/diaryIndex";
import type { DiaryEntry } from "../../domain/models";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { askGemini, GeminiError } from "../../infrastructure/gemini";
import { useGeminiKey } from "./useGeminiKey";
import { primaryButtonStyle, secondaryButtonStyle, errorTextStyle, LINE_2, TEXT_SUB, TEXT_MUTED, ACCENT } from "../uiStyles";

const DiaryIndexRow: React.FC = () => {
  const store = useLifeStore();
  const { key } = useGeminiKey();
  const [entries, setEntries] = useState<DiaryEntry[] | null>(null);
  const [idx, setIdx] = useState<DiaryIndex>({});
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const stop = useRef(false);

  useEffect(() => {
    void Promise.all([store.getDiary(), store.getDiaryIndex()])
      .then(([e, i]) => {
        setEntries(e);
        setIdx(i);
      })
      .catch((e: unknown) => console.error(e));
  }, [store]);

  if (!entries) return null;
  const target = entries.filter((e) => e.text.trim().length >= 8);
  const todo = target.filter((e) => needsIndex(e, idx));
  const est = estimateIndexYen(todo);
  const estAll = estimateIndexYen(target);

  const run = async (list: DiaryEntry[] = todo): Promise<void> => {
    setRunning(true);
    setError(null);
    setDone(0);
    stop.current = false;
    const ask = (parts: Parameters<typeof askGemini>[1], opts?: Parameters<typeof askGemini>[2]): Promise<string> => askGemini(key, parts, opts);
    let acc = { ...idx };
    let count = 0;
    try {
      // 新しい日記から作る（日記に聞くでよく使うので）。3つずつ並べて送る
      const chunks = chunkEntries([...list].sort((a, b) => b.date.localeCompare(a.date)));
      let next = 0;
      const worker = async (): Promise<void> => {
        while (!stop.current && next < chunks.length) {
          const chunk = chunks[next++];
          let part: DiaryIndex;
          try {
            part = await indexEntries(ask, chunk, { liteOnly: true });
          } catch (e) {
            stop.current = true; // ほかの2つも止める
            throw e;
          }
          if (Object.keys(part).length) await store.saveDiaryIndex(part);
          acc = { ...acc, ...part };
          count += chunk.length;
          setIdx(acc);
          setDone(count);
        }
      };
      await Promise.all([worker(), worker(), worker()]);
    } catch (e) {
      console.error(e);
      setError(e instanceof GeminiError ? e.message : "途中で止まった。もう一度押すと残りから続ける");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div style={{ marginTop: 14, paddingTop: 12, borderTop: `1px solid ${LINE_2}`, display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
        <span style={{ fontSize: "0.85rem", fontWeight: 700, color: TEXT_SUB }}>日記の要約（索引）</span>
        <span style={{ fontSize: "0.78rem", color: TEXT_MUTED }}>
          {target.length - todo.length}/{target.length}件
        </span>
      </div>
      <span style={{ fontSize: "0.76rem", color: TEXT_MUTED, lineHeight: 1.7 }}>
        日記1件ごとに要約（長い日記は話題を全部、短い日記は本文そのまま）・出てくる人・気持ち・初めての出来事・手がかりの言葉を作っておくと、「日記に聞く」が10年分から日を選んで本文を読み直して答えられる。新しく保存した日記は自動で作る（1件0.1円くらい）。
      </span>
      {error && <p style={errorTextStyle}>{error}</p>}
      {running ? (
        <>
          <span style={{ fontSize: "0.82rem", color: ACCENT }}>
            作っています… {done}件（閉じずに待ってね）
          </span>
          <button type="button" onClick={() => (stop.current = true)} style={secondaryButtonStyle}>
            ここで止める（続きはあとで）
          </button>
        </>
      ) : todo.length > 0 ? (
        <button type="button" disabled={!key} onClick={() => void run()} style={primaryButtonStyle}>
          残り{todo.length.toLocaleString()}件をまとめて作る（約{est.yen}円）
        </button>
      ) : (
        <span style={{ fontSize: "0.8rem", color: ACCENT }}>全部の日記に要約がある</span>
      )}
      {!running && target.length > 0 && (
        // 本文は触らず、要約だけを全部いまの作り方で作り直す（前の要約は上書き）
        <button
          type="button"
          disabled={!key}
          onClick={() => {
            if (window.confirm(`全部の日記（${target.length.toLocaleString()}件）の要約を作り直す？日記の本文は変わらない。約${estAll.yen}円`)) void run(target);
          }}
          style={{ ...secondaryButtonStyle, fontSize: "0.8rem" }}
        >
          要約を全部作り直す（約{estAll.yen}円）
        </button>
      )}
    </div>
  );
};

export default DiaryIndexRow;
