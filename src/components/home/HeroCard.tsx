// src/components/home/HeroCard.tsx — ホームの上の写真。日付・検索・設定と、日記の入口をのせる（2026-12-26 本人が「写真の案」を選択）
//
// ホームの中では書かせず、いつもの書く画面（日記のタブの DiaryEditor）を開く。書く場所が2つに分かれると、下書きや写真が日記から外れやすいため。
// まだ書いていない日も、書いてとは言わない（本人の希望）。何を出すかは domain/homeHero.ts。
import React, { useEffect, useMemo, useState } from "react";
import { draftLeft, readDraft } from "../../domain/diaryDraft";
import { firstLine, homeHero } from "../../domain/homeHero";
import { markFromHome, setHibiDate, setNewIntent, type NewIntent, type OpenFn } from "../../navigation";
import { DRAFT_EVENT } from "../hibi/DiaryEditor";
import { resolveRef } from "../hibi/uploadQueue";
import { useDiary } from "../hibi/useDiary";
import SearchButton from "../search/SearchButton";
import { ACCENT, contentMaxWidth, SURFACE_2, TEXT_MAIN } from "../uiStyles";
import HeroPhoto from "./HeroPhoto";
import { Icon } from "./parts";

const WEEK = "日月火水木金土";
const PALE = "#f0e6d6";
const tool: React.CSSProperties = { width: 44, height: 44, padding: 0, border: "none", background: "transparent", color: "#fff", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 };
const small: React.CSSProperties = { background: "transparent", border: "none", padding: "9px 0", display: "inline-flex", alignItems: "center", gap: 6, fontSize: "0.86rem", color: "#fff", whiteSpace: "nowrap" };

const HeroCard: React.FC<{ today: string; onOpen: OpenFn }> = ({ today, onOpen }) => {
  const diary = useDiary();
  const [seen, setSeen] = useState(0);
  // 閉じたあとに写真が下書きへ足されることがあるので、知らせが来たら見直す
  useEffect(() => {
    const again = (): void => setSeen((n) => n + 1);
    window.addEventListener(DRAFT_EVENT, again);
    return () => window.removeEventListener(DRAFT_EVENT, again);
  }, []);
  const { written, memory, photos, old } = useMemo(() => homeHero(diary.entries, today, resolveRef), [diary.entries, today]);
  const draft = useMemo(() => readDraft(null, today) !== null || (written.length > 0 && draftLeft(written[0], resolveRef) !== null), [written, today, seen]);
  /** 1枚も読めなかった写真の組 */
  const [failed, setFailed] = useState("");
  const set = photos.join(" ");
  const pictured = set !== "" && failed !== set;

  const d = new Date(`${today}T00:00:00`);
  const write = (how: NewIntent): void => {
    setNewIntent(how);
    markFromHome();
    onOpen("hibi");
  };
  const show = (date: string): void => {
    setHibiDate(date);
    onOpen("hibi");
  };
  const done = written.length > 0;
  const year = memory ? `${memory.date.slice(0, 4)}年の今日` : "";
  const label = done ? ["今日の日記", draft && "書きかけの続きがある", pictured && old && `写真は${year}`].filter(Boolean).join("・") : year;
  const text = done ? firstLine(written.map((e) => e.text).join("\n")) : memory ? firstLine(memory.text) : "今日はどんな日だった？";
  return (
    <section aria-label="今日" style={{ position: "relative", width: "100%", maxWidth: contentMaxWidth, minHeight: "calc(214px + env(safe-area-inset-top))", boxSizing: "border-box", display: "flex", flexDirection: "column", overflow: "hidden", background: SURFACE_2, color: TEXT_MAIN, flexShrink: 0 }}>
      {pictured && <HeroPhoto key={set} refs={photos} onNone={() => setFailed(set)} />}
      <div style={{ position: "relative", display: "flex", alignItems: "center", gap: 10, padding: "calc(8px + env(safe-area-inset-top)) 6px 0 16px", color: "#fff" }}>
        <h1 aria-label={`${d.getMonth() + 1}月${d.getDate()}日（${WEEK[d.getDay()]}）`} style={{ flex: 1, minWidth: 0, margin: 0, display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: "2.9rem", lineHeight: 1, fontWeight: 800, letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums" }}>{d.getDate()}</span>
          <span style={{ fontSize: "0.8rem", lineHeight: 1.35, fontWeight: 500, whiteSpace: "nowrap" }}>
            <span style={{ display: "block" }}>{d.getMonth() + 1}月</span>
            <span style={{ display: "block" }}>{WEEK[d.getDay()]}曜日</span>
          </span>
        </h1>
        <SearchButton style={tool} />
        <button type="button" aria-label="設定" onClick={() => onOpen("settings")} style={tool}>
          <Icon color="#fff">
            <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
            <circle cx="15" cy="7" r="2" />
            <circle cx="9" cy="17" r="2" />
          </Icon>
        </button>
      </div>
      {/* 読み終わるまでは、書いた日か分からないので中身を隠しておく（場所だけ取る） */}
      <div style={{ position: "relative", flex: 1, display: "flex", flexDirection: "column", visibility: diary.loaded ? "visible" : "hidden" }}>
        <button
          type="button"
          onClick={() => (done ? show(today) : memory ? show(memory.date) : write("diary"))}
          style={{ flex: 1, width: "100%", display: "flex", flexDirection: "column", justifyContent: "flex-end", textAlign: "left", background: "transparent", border: "none", padding: done ? "16px 16px 14px" : "16px 16px 4px", color: "#fff", textShadow: "0 1px 4px rgba(0,0,0,0.55)" }}
        >
          {label && <span style={{ fontSize: "0.75rem", color: draft && done ? ACCENT : PALE }}>{label}</span>}
          {text && <span style={{ fontSize: "1.06rem", fontWeight: 700, lineHeight: 1.45, display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: 2, overflow: "hidden", overflowWrap: "anywhere" }}>{text}</span>}
        </button>
        {!done && (
          <div style={{ display: "flex", alignItems: "center", gap: 18, padding: "0 16px 10px" }}>
            <button type="button" onClick={() => write("voice")} style={small}>
              <Icon color="#fff">
                <rect x="9" y="3.5" width="6" height="11" rx="3" />
                <path d="M5.5 11.5a6.5 6.5 0 0013 0M12 18v3" />
              </Icon>
              話す
            </button>
            <button type="button" onClick={() => write("photo")} style={small}>
              <Icon color="#fff">
                <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
                <path d="M4 17l5-5 4 4 3-3 4 4" />
                <circle cx="15.5" cy="9.5" r="1.3" />
              </Icon>
              写真
            </button>
            <button type="button" onClick={() => write("diary")} style={{ marginLeft: "auto", background: ACCENT, border: "none", borderRadius: 99, padding: "8px 18px", fontSize: "0.86rem", fontWeight: 800, color: "#1a160f", whiteSpace: "nowrap" }}>
              {draft ? "続きを書く" : "今日を書く"}
            </button>
          </div>
        )}
      </div>
    </section>
  );
};

export default HeroCard;
