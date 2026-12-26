// src/components/home/HeroCard.tsx — ホームの上の写真（本人が選んだ1枚に固定）。日付・検索・設定と、日記の入口をのせる
//
// 写真を押すと、選び直しと位置合わせ（HomePhotoSheet）。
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
import { ACCENT, contentMaxWidth, LINE_2, SURFACE_2, TEXT_MAIN, TEXT_SUB } from "../uiStyles";
import HomePhotoSheet from "./HomePhotoSheet";
import { HERO_HEIGHT, Icon, scrim } from "./parts";
import { useHomePhoto } from "./useHomePhoto";

const WEEK = "日月火水木金土";
const SHADOW = "0 1px 4px rgba(0,0,0,0.6)";
const tool: React.CSSProperties = { width: 44, height: 44, padding: 0, border: "none", background: "transparent", color: "#fff", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 };
const small: React.CSSProperties = { background: "transparent", border: "none", padding: "9px 0", display: "inline-flex", alignItems: "center", gap: 6, fontSize: "0.86rem", fontWeight: 600, color: "#fff", whiteSpace: "nowrap", textShadow: SHADOW };
const main: React.CSSProperties = { marginLeft: "auto", background: ACCENT, border: "none", borderRadius: 99, padding: "8px 18px", fontSize: "0.86rem", fontWeight: 800, color: "#1a160f", whiteSpace: "nowrap" };

/** 日記の入口。書いた日は「書いた」の印になる */
const DiaryLine: React.FC<{ today: string; onOpen: OpenFn }> = ({ today, onOpen }) => {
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
  const row: React.CSSProperties = { position: "relative", display: "flex", alignItems: "center", gap: 18, minHeight: 44, padding: "0 16px 10px" };
  if (!diary.loaded) return <div style={row} />; // 読み終わるまでは、書いた日か分からない（場所だけ取る）
  if (written.length > 0) {
    const photos = written.flatMap((e) => e.photos ?? []);
    const videos = photos.filter((p) => isVideo(resolveRef(p))).length;
    const count = written.reduce((n, e) => n + charCount(e.text), 0);
    const facts = [count > 0 && `${count.toLocaleString("ja-JP")}文字`, photos.length > videos && `写真${photos.length - videos}枚`, videos > 0 && `動画${videos}本`].filter(Boolean).join("・");
    return (
      <button
        type="button"
        onClick={() => {
          setHibiDate(today);
          onOpen("hibi");
        }}
        style={{ ...row, gap: 9, width: "100%", background: "transparent", border: "none", textAlign: "left", color: "#fff", textShadow: SHADOW }}
      >
        <span aria-hidden style={{ width: 22, height: 22, borderRadius: 99, background: ACCENT, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <Icon color="#1a160f" size={13}>
            <path d="M5 12l5 5 9-10" strokeWidth="3.2" />
          </Icon>
        </span>
        <strong style={{ fontSize: "0.92rem", whiteSpace: "nowrap" }}>今日の日記</strong>
        <span style={{ flex: 1, minWidth: 0, fontSize: "0.78rem", color: draft ? ACCENT : "#f0e6d6" }}>{draft ? "書きかけの続きがある" : facts}</span>
        <span aria-hidden style={{ color: ACCENT, fontSize: "1.1rem", lineHeight: 1 }}>›</span>
      </button>
    );
  }
  return (
    <div role="group" aria-label="今日の日記" style={row}>
      <button type="button" aria-label="日記を話して書く" onClick={() => write("voice")} style={small}>
        <Icon color="#fff">
          <rect x="9" y="3.5" width="6" height="11" rx="3" />
          <path d="M5.5 11.5a6.5 6.5 0 0013 0M12 18v3" />
        </Icon>
        話す
      </button>
      <button type="button" aria-label="日記に写真を入れる" onClick={() => write("photo")} style={small}>
        <Icon color="#fff">
          <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
          <path d="M4 17l5-5 4 4 3-3 4 4" />
          <circle cx="15.5" cy="9.5" r="1.3" />
        </Icon>
        写真
      </button>
      <button type="button" onClick={() => write("diary")} style={main}>
        {draft ? "日記の続きを書く" : "日記を書く"}
      </button>
    </div>
  );
};

const HeroCard: React.FC<{ today: string; onOpen: OpenFn }> = ({ today, onOpen }) => {
  const { photo, url, loaded } = useHomePhoto();
  const [sheet, setSheet] = useState(false);
  const d = new Date(`${today}T00:00:00`);
  return (
    <>
      <section aria-label="今日" style={{ position: "relative", width: "100%", maxWidth: contentMaxWidth, height: `calc(${HERO_HEIGHT}px + env(safe-area-inset-top))`, boxSizing: "border-box", display: "flex", flexDirection: "column", overflow: "hidden", background: SURFACE_2, color: TEXT_MAIN, flexShrink: 0 }}>
        {url && photo && (
          <>
            <img src={url} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: `${photo.x}% ${photo.y}%` }} />
            <div aria-hidden style={{ position: "absolute", inset: 0, background: scrim }} />
          </>
        )}
        <div style={{ position: "relative", display: "flex", alignItems: "center", gap: 10, padding: "calc(8px + env(safe-area-inset-top)) 6px 0 16px", color: "#fff" }}>
          <h1 aria-label={`${d.getMonth() + 1}月${d.getDate()}日（${WEEK[d.getDay()]}）`} style={{ flex: 1, minWidth: 0, margin: 0, display: "flex", alignItems: "center", gap: 10, textShadow: SHADOW }}>
            <span style={{ fontSize: "2.9rem", lineHeight: 1, fontWeight: 800, letterSpacing: "-0.02em", fontVariantNumeric: "tabular-nums" }}>{d.getDate()}</span>
            <span style={{ fontSize: "0.8rem", lineHeight: 1.35, fontWeight: 700, whiteSpace: "nowrap" }}>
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
        {/* 写真を押すと選び直せる。まだ選んでいなければ、ここに入口を出す */}
        <button type="button" aria-label={url ? "ホームの写真を変える" : "ホームの写真を選ぶ"} onClick={() => setSheet(true)} style={{ position: "relative", flex: 1, width: "100%", minHeight: 0, background: "transparent", border: "none", padding: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
          {loaded && !photo && (
            <span style={{ border: `1px dashed ${LINE_2}`, borderRadius: 14, padding: "10px 18px", fontSize: "0.84rem", color: TEXT_SUB }}>お気に入りの写真を選ぶ</span>
          )}
        </button>
        <DiaryLine today={today} onOpen={onOpen} />
      </section>
      {sheet && <HomePhotoSheet photo={photo} url={url} onClose={() => setSheet(false)} />}
    </>
  );
};

export default HeroCard;
