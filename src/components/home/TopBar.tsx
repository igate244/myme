// src/components/home/TopBar.tsx — ホームのいちばん上の1段：日付・日記の入口（書く・話す・写真）・子どもの成長に残す・検索・設定
//
// 2026-12-27 本人「ホームの写真のとこは消して情報量を増やそう」。それまでは、選んだ写真の上にのせていた（戻し先 keep/before-no-photo）。
// ホームの中では日記を書かせず、いつもの書く画面（日記のタブの DiaryEditor）を開く。書く場所が2つに分かれると、下書きや写真が日記から外れやすいため。
// まだ書いていない日も、書いてとは言わない（本人の希望）。書いた文はホームには出さない。
import React, { useEffect, useMemo, useState } from "react";
import { charCount } from "../../domain/diary";
import { draftLeft, readDraft } from "../../domain/diaryDraft";
import { isVideo } from "../../domain/photos";
import { markFromHome, setHibiDate, setNewIntent, type NewIntent, type OpenFn } from "../../navigation";
import { DRAFT_EVENT } from "../hibi/DiaryEditor";
import { resolveRef } from "../hibi/uploadQueue";
import { useDiary } from "../hibi/useDiary";
import SearchButton from "../search/SearchButton";
import { ACCENT, contentMaxWidth, fixedHeaderStyle, lit, LIT_TEXT, NUM, SURFACE_2, TEXT_MAIN, TEXT_SUB } from "../uiStyles";
import GrowthKey from "./GrowthKey";
import { Icon, MicIcon } from "./parts";

const WEEK = "日月火水木金土";
const INK = LIT_TEXT;
const KEY = "min(40px, 9.7vw)"; // 狭い画面でも1段に収める。入りきらない時は「日記」の字だけ外す（index.css の .diary-word）
const tool: React.CSSProperties = { width: KEY, height: 46, padding: 0, border: "none", background: "transparent", color: TEXT_SUB, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 };
const pill: React.CSSProperties = { height: 38, minWidth: 0, boxSizing: "border-box", overflow: "hidden", border: "none", borderRadius: 99, padding: "0 12px 0 10px", display: "inline-flex", alignItems: "center", gap: 5, fontSize: "0.86rem", fontWeight: 600, whiteSpace: "nowrap" };

/** 日記の入口。書いていない日は「日記」、書いた日はチェックだけ（話す・写真は、書いた日もその日記に足せる） */
const DiaryKeys: React.FC<{ today: string; onOpen: OpenFn }> = ({ today, onOpen }) => {
  const diary = useDiary();
  const [seen, setSeen] = useState(0);
  // 閉じたあとに写真が下書きへ足されることがあるので、知らせが来たら見直す
  useEffect(() => {
    const again = (): void => setSeen((n) => n + 1);
    window.addEventListener(DRAFT_EVENT, again);
    return () => window.removeEventListener(DRAFT_EVENT, again);
  }, []);
  const written = useMemo(() => diary.entries.filter((e) => e.date === today).sort((a, b) => a.createdAt - b.createdAt), [diary.entries, today]);
  const draft = useMemo(() => readDraft(null, today) !== null || (written.length > 0 && draftLeft(written[0], resolveRef) !== null), [written, today, seen]);
  const write = (how: NewIntent): void => {
    setNewIntent(how);
    markFromHome();
    onOpen("hibi");
  };
  const show = (): void => {
    setHibiDate(today);
    onOpen("hibi");
  };
  const photos = written.flatMap((e) => e.photos ?? []);
  const videos = photos.filter((p) => isVideo(resolveRef(p))).length;
  const count = written.reduce((n, e) => n + charCount(e.text), 0);
  // 画面では字数を出さない（2026-12-27 本人「書いてればチェックマークでオーケー」）。読み上げにだけ使う
  const facts = [count > 0 && `${count.toLocaleString("ja-JP")}字`, photos.length > videos && `写真${photos.length - videos}枚`, videos > 0 && `動画${videos}本`].filter((f): f is string => Boolean(f));
  const done = written.length > 0 && !draft;
  return (
    <div role="group" aria-label="今日の日記" style={{ display: "flex", alignItems: "center", minWidth: 0, height: 46, boxSizing: "border-box", padding: 4, borderRadius: 99, background: SURFACE_2 }}>
      {/* 読み終わるまでは、書いた日か分からないので押せない（場所だけ取る） */}
      <button
        type="button"
        disabled={!diary.loaded}
        className={done ? undefined : "diary-word"}
        aria-label={done ? `今日の日記を見る（${facts.join("・") || "書いた"}）` : draft ? "日記の続きを書く" : "日記を書く"}
        onClick={() => (written.length > 0 ? show() : write("diary"))}
        style={{ ...pill, ...(done ? { width: KEY, padding: 0, justifyContent: "center" } : null), background: "transparent", ...(done || !diary.loaded ? {} : lit), color: done ? TEXT_MAIN : INK }}
      >
        <Icon color={done ? ACCENT : diary.loaded ? INK : "transparent"} size={done ? 20 : 16}>
          {done ? <path d="M5 12l5 5 9-10" strokeWidth="2.4" /> : <path d="M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19z" />}
        </Icon>
        {!done && <span className="word" style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", opacity: diary.loaded ? 1 : 0 }}>{draft ? "続き" : "日記"}</span>}
      </button>
      <button type="button" aria-label="日記を話して書く" onClick={() => write("voice")} style={{ ...tool, height: 44 }}>
        <MicIcon color={TEXT_MAIN} />
      </button>
      <button type="button" aria-label="日記に写真を入れる" onClick={() => write("photo")} style={{ ...tool, height: 44 }}>
        <Icon color={TEXT_MAIN}>
          <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
          <path d="M4 17l5-5 4 4 3-3 4 4" />
          <circle cx="15.5" cy="9.5" r="1.3" />
        </Icon>
      </button>
    </div>
  );
};

/** 下に送っても、日付と日記の入口は上に残す（2026-12-27 本人の希望）。ほかのページの上の段（fixedHeaderStyle）と同じ残し方で、線は引かない */
const bar: React.CSSProperties = { ...fixedHeaderStyle, padding: "calc(6px + env(safe-area-inset-top)) 4px 6px 16px" };

const TopBar: React.FC<{ today: string; onOpen: OpenFn; growth: { ready: boolean; press: () => void } }> = ({ today, onOpen, growth }) => {
  const d = new Date(`${today}T00:00:00`);
  return (
    <header style={bar}>
      <div className="home-top" style={{ width: "100%", maxWidth: contentMaxWidth, display: "flex", alignItems: "center" }}>
        <h1 aria-label={`${d.getMonth() + 1}月${d.getDate()}日（${WEEK[d.getDay()]}）`} style={{ flex: "1 0 auto", margin: 0, display: "flex", alignItems: "center", gap: 7 }}>
          <span style={{ fontSize: "2.5rem", lineHeight: 1, ...NUM }}>{d.getDate()}</span>
          <span style={{ fontSize: "0.72rem", lineHeight: 1.4, fontWeight: 500, letterSpacing: "0.04em", whiteSpace: "nowrap", color: TEXT_SUB }}>
            <span style={{ display: "block" }}>{d.getMonth() + 1}月</span>
            <span style={{ display: "block" }}>{WEEK[d.getDay()]}曜</span>
          </span>
        </h1>
        <DiaryKeys today={today} onOpen={onOpen} />
        <span style={{ width: 4, flexShrink: 0 }} />
        <GrowthKey width={KEY} ready={growth.ready} onClick={growth.press} />
        <SearchButton style={tool} />
        <button type="button" aria-label="設定" onClick={() => onOpen("settings")} style={tool}>
          <Icon color={TEXT_SUB}>
            <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
            <circle cx="15" cy="7" r="2" />
            <circle cx="9" cy="17" r="2" />
          </Icon>
        </button>
      </div>
    </header>
  );
};

export default TopBar;
