// src/components/export/ExportPage.tsx — 期間を選んで、記録を文字のファイル1つにする（ほかのAIに渡して質問するため。2027-01-01 本人の希望）
//
// 入口は「AIに聞く」の最初の画面と、設定。ホームには置かない。中身は domain/exportText.ts が端末の中で作る（AIもサーバーも使わない）。
// .txt にしているのは、共有の画面が受け取れて、どのAIのアプリにも付けられるから（.md は Android の共有で断られることがある）。
import React, { useEffect, useMemo, useState } from "react";
import { useAuth } from "../../auth/AuthContext";
import type { Span } from "../../domain/askRecords";
import { bodyDaysFor, buildExport, DEFAULT_PARTS, openExport, PARTS, type ExportBook, type PartId } from "../../domain/exportText";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { useToday } from "../../hooks/useToday";
import { loadAskRecords } from "../../store/askRecords";
import { canShareFile, downloadBlob, textFile } from "../../utils/download";
import FullPage from "../FullPage";
import PickChip, { Check } from "../PickChip";
import { backButtonStyle, cardStyle, errorTextStyle, inputStyle, LINE, LINE_2, NUM, pickedGold, primaryButtonStyle, secondaryButtonStyle, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";

/** これより長いと、AIが全部は読み切れないことがある（文字数） */
const LONG = 450_000;

type Choice = "last" | "this" | "month" | "own";

const lastDay = (month: string): string => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).toISOString().slice(0, 10);
const spansOf = (today: string): Record<Exclude<Choice, "own">, Span> => {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7));
  const month = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
  return { last: { from: `${y - 1}-01-01`, to: `${y - 1}-12-31` }, this: { from: `${y}-01-01`, to: today }, month: { from: `${month}-01`, to: lastDay(month) } };
};
/** 「約16万字」「約8,000字」 */
const chars = (n: number): string => (n >= 100_000 ? `約${Math.round(n / 10_000)}万字` : n >= 10_000 ? `約${(n / 10_000).toFixed(1).replace(".0", "")}万字` : n >= 1000 ? `約${(Math.round(n / 100) * 100).toLocaleString()}字` : n > 0 ? `${n}字` : "なし");

const label: React.CSSProperties = { margin: "0 2px 9px", fontSize: "0.82rem", fontWeight: 600, color: TEXT_SUB };
const date: React.CSSProperties = { ...inputStyle, flex: 1, minWidth: 0, width: "auto", padding: "10px 8px", fontSize: "0.9rem", colorScheme: "dark" };

const ExportPage: React.FC<{ onClose: () => void; zIndex?: number }> = ({ onClose, zIndex }) => {
  const { user } = useAuth();
  const store = useLifeStore();
  const today = useToday();
  const uid = user?.uid;
  const spans = useMemo(() => spansOf(today), [today]);
  // 年の初めは、去年のまとめが先
  const [pick, setPick] = useState<Choice>(Number(today.slice(5, 7)) <= 2 ? "last" : "this");
  const [own, setOwn] = useState<Span>(spans.month);
  const span = pick === "own" ? own : spans[pick];
  const valid = span.from !== "" && span.to !== "" && span.from <= span.to;
  const [parts, setParts] = useState<PartId[]>(DEFAULT_PARTS);
  const [got, setGot] = useState<{ book: ExportBook; days: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [again, setAgain] = useState(0);

  // からだ・スマホ・部屋は、期間に足りる分だけ読む。前の期間を選んで足りなくなったら読み直す
  const need = valid ? bodyDaysFor(span, today) : 0;
  const enough = got !== null && got.days >= need;
  useEffect(() => {
    if (!uid || !valid || enough) return;
    let alive = true;
    const days = Math.max(400, need);
    setError(null);
    loadAskRecords(store, uid, today, days).then(
      (r) => {
        if (alive) setGot({ book: openExport(r), days });
      },
      (e: unknown) => {
        console.error(e);
        if (alive) setError("記録を読み込めなかった。電波のいい所で、もう一度開いてみて");
      },
    );
    return () => {
      alive = false;
    };
  }, [uid, store, today, valid, enough, need, again]);

  const file = useMemo(() => (got && enough && valid ? buildExport(got.book, span, parts) : null), [got, enough, valid, span.from, span.to, parts]);
  const failed = got?.book.records.failed ?? [];
  const ready = file !== null && parts.length > 0;
  const shareable = useMemo(() => canShareFile(textFile("a.txt", "a")), []);

  const change = (f: () => void): void => {
    setSaid(null);
    f();
  };
  const toggle = (id: PartId): void => change(() => setParts((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id])));

  const save = (): void => {
    if (!file) return;
    downloadBlob(file.name, textFile(file.name, file.text));
    setError(null);
    setSaid(`「${file.name}」を保存した。AIのアプリの＋から、ファイル（ダウンロード）を選んで渡してね`);
  };
  const share = async (): Promise<void> => {
    if (!file) return;
    setError(null);
    try {
      await navigator.share({ files: [textFile(file.name, file.text)] });
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") return; // 自分で閉じた
      console.error(e);
      setError("送れなかった。「スマホに保存」してから、AIのアプリで選んでみて");
    }
  };

  return (
    <FullPage
      label="AIに渡すファイル"
      box={zIndex === undefined ? undefined : { zIndex }}
      header={
        <>
          <button type="button" onClick={onClose} style={{ ...backButtonStyle, whiteSpace: "nowrap", flexShrink: 0 }}>
            <span style={{ fontSize: "1.5rem", lineHeight: 1, marginTop: -2 }}>‹</span>戻る
          </button>
          <h1 style={{ flex: 1, minWidth: 0, margin: 0, fontSize: "1rem", fontWeight: 700, color: TEXT_MAIN, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>AIに渡すファイル</h1>
        </>
      }
      footer={
        <>
          <div aria-live="polite" style={{ minHeight: "1.6em", margin: "0 2px 8px", fontSize: "0.8rem", lineHeight: 1.6, color: TEXT_SUB }}>
            {said ?? (!valid ? "はじめの日と終わりの日を入れてね" : file ? (parts.length === 0 ? "入れるものを1つは選んでね" : `全部で${chars(file.text.length)}${file.text.length > LONG ? "。長いので、AIが読み切れないことがある。期間を分けるか、種類を外すと確か" : ""}`) : error ? "" : "記録を読んでいます…")}
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            {shareable && (
              <button type="button" disabled={!ready} onClick={() => void share()} style={{ ...secondaryButtonStyle, flex: 1, minHeight: 48, opacity: ready ? 1 : 0.5 }}>
                アプリに送る
              </button>
            )}
            <button type="button" disabled={!ready} onClick={save} style={{ ...primaryButtonStyle, flex: 1.4, width: "auto", minHeight: 48, opacity: ready ? 1 : 0.5 }}>
              スマホに保存
            </button>
          </div>
        </>
      }
    >
      <p style={{ margin: "2px 2px 20px", fontSize: "0.86rem", lineHeight: 1.8, color: TEXT_SUB }}>選んだ期間の記録を、文字のファイル1つにする。ClaudeなどのAIに渡すと、そのまま色々聞ける。</p>

      <section aria-label="期間" style={{ marginBottom: 22 }}>
        <h2 style={label}>期間</h2>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {([["last", `${spans.last.from.slice(0, 4)}年`], ["this", `${today.slice(0, 4)}年`], ["month", `${Number(spans.month.from.slice(5, 7))}月`], ["own", "自分で選ぶ"]] as Array<[Choice, string]>).map(([id, name]) => (
            <PickChip key={id} on={pick === id} onClick={() => change(() => setPick(id))}>
              {name}
            </PickChip>
          ))}
        </div>
        {pick === "own" && (
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 12 }}>
            <input type="date" aria-label="はじめの日" value={own.from} max={today} onChange={(e) => change(() => setOwn((s) => ({ ...s, from: e.target.value })))} style={date} />
            <span style={{ color: TEXT_MUTED }}>〜</span>
            <input type="date" aria-label="終わりの日" value={own.to} max={today} onChange={(e) => change(() => setOwn((s) => ({ ...s, to: e.target.value })))} style={date} />
          </div>
        )}
      </section>

      <section aria-label="入れるもの">
        <h2 style={label}>入れるもの</h2>
        <div style={{ ...cardStyle, padding: "2px 14px", marginBottom: 12 }}>
          {PARTS.map((p, i) => {
            const on = parts.includes(p.id);
            return (
              <button
                key={p.id}
                type="button"
                role="checkbox"
                aria-checked={on}
                aria-label={p.label}
                onClick={() => toggle(p.id)}
                style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", minHeight: 56, padding: "8px 0", background: "transparent", border: "none", borderTop: i ? `1px solid ${LINE}` : "none", textAlign: "left", cursor: "pointer" }}
              >
                <span aria-hidden="true" style={{ width: 22, height: 22, borderRadius: 7, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0, boxSizing: "border-box", ...(on ? { ...pickedGold, border: "1px solid transparent" } : { background: "transparent", border: `1px solid ${LINE_2}` }) }}>{on && <Check size={12} />}</span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: "0.92rem", color: on ? TEXT_MAIN : TEXT_SUB }}>{p.label}</span>
                  <span style={{ display: "block", marginTop: 1, fontSize: "0.74rem", lineHeight: 1.5, color: TEXT_MUTED }}>{p.note}</span>
                </span>
                <span style={{ ...NUM, flexShrink: 0, fontSize: "0.78rem", color: TEXT_MUTED }}>{file ? chars(file.sizes[p.id]) : ""}</span>
              </button>
            );
          })}
        </div>
        <p style={{ margin: "0 2px", fontSize: "0.76rem", lineHeight: 1.8, color: TEXT_MUTED }}>日ごとのスイッチ4つと、写真・動画そのものは入らない。パスワードやカード番号のような数字は伏せる。家族や価値観など日付のないものは、今の状態を入れる。</p>
        {failed.length > 0 && (
          <p style={errorTextStyle}>
            {failed.join("・")}は、うまく読めなかった。
            <button type="button" onClick={() => { setGot(null); setAgain((n) => n + 1); }} style={{ ...secondaryButtonStyle, marginLeft: 8, padding: "6px 12px", fontSize: "0.78rem" }}>
              読み直す
            </button>
          </p>
        )}
        {error && <p role="alert" style={errorTextStyle}>{error}</p>}
      </section>
    </FullPage>
  );
};

export default ExportPage;
