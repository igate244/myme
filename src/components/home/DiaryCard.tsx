// src/components/home/DiaryCard.tsx — ホームの日記の欄。書く画面への近道（2026-12-26）
//
// ホームの中では書かせず、いつもの書く画面（日記のタブの DiaryEditor）を開く。書く場所が2つに分かれると、下書きや写真が日記から外れやすいため。
// まだ書いていない日も、書いてとは言わない（本人の希望）。書いた文はホームには出さない（人の前で開くことがある）。
import React, { useEffect, useMemo, useState } from "react";
import { charCount } from "../../domain/diary";
import { draftLeft, readDraft } from "../../domain/diaryDraft";
import { isVideo } from "../../domain/photos";
import { markFromHome, setHibiDate, setNewIntent, type NewIntent, type OpenFn } from "../../navigation";
import { DRAFT_EVENT } from "../hibi/DiaryEditor";
import { resolveRef } from "../hibi/uploadQueue";
import { useDiary } from "../hibi/useDiary";
import { ACCENT, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import { Chevron, homeCard, homeRow, Icon } from "./parts";

const small: React.CSSProperties = { background: "transparent", border: "none", padding: "6px 0", display: "inline-flex", alignItems: "center", gap: 6, fontSize: "0.84rem", color: TEXT_SUB, whiteSpace: "nowrap" };

const DiaryCard: React.FC<{ today: string; onOpen: OpenFn }> = ({ today, onOpen }) => {
  const diary = useDiary();
  const [seen, setSeen] = useState(0);
  // 閉じたあとに写真が下書きへ足されることがあるので、知らせが来たら見直す
  useEffect(() => {
    const again = (): void => setSeen((n) => n + 1);
    window.addEventListener(DRAFT_EVENT, again);
    return () => window.removeEventListener(DRAFT_EVENT, again);
  }, []);
  const written = useMemo(() => diary.entries.filter((e) => e.date === today).sort((a, b) => a.createdAt - b.createdAt), [diary.entries, today]);
  const draft = useMemo(() => (written.length > 0 ? readDraft(null, today) !== null || draftLeft(written[0], resolveRef) !== null : readDraft(null, today) !== null), [written, today, seen]);

  const write = (how: NewIntent): void => {
    setNewIntent(how);
    markFromHome();
    onOpen("hibi");
  };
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
        style={homeRow}
      >
        <span aria-hidden style={{ width: 22, height: 22, borderRadius: 99, background: ACCENT, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <Icon color="#1a160f" size={13}>
            <path d="M5 12l5 5 9-10" strokeWidth="3.2" />
          </Icon>
        </span>
        <strong style={{ fontSize: "0.92rem", whiteSpace: "nowrap" }}>今日の日記</strong>
        <span style={{ flex: 1, minWidth: 0, fontSize: "0.78rem", color: draft ? ACCENT : TEXT_MUTED }}>{draft ? "書きかけの続きがある" : facts}</span>
        <Chevron />
      </button>
    );
  }
  return (
    // 読み終わるまでは、書いた日か分からないので中身を隠しておく（場所だけ取る）
    <section aria-label="今日の日記" style={{ ...homeCard, visibility: diary.loaded ? "visible" : "hidden" }}>
      <button type="button" onClick={() => write("diary")} style={{ display: "block", width: "100%", textAlign: "left", background: "transparent", border: "none", padding: "2px 0 10px", fontSize: "1rem", color: TEXT_MUTED }}>
        {draft ? "書きかけの続きを書く" : "今日はどんな日だった？"}
      </button>
      <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
        <button type="button" onClick={() => write("voice")} style={small}>
          <Icon color={ACCENT}>
            <rect x="9" y="3.5" width="6" height="11" rx="3" />
            <path d="M5.5 11.5a6.5 6.5 0 0013 0M12 18v3" />
          </Icon>
          話す
        </button>
        <button type="button" onClick={() => write("photo")} style={small}>
          <Icon color={TEXT_SUB}>
            <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
            <path d="M4 17l5-5 4 4 3-3 4 4" />
            <circle cx="15.5" cy="9.5" r="1.3" />
          </Icon>
          写真
        </button>
        <button type="button" onClick={() => write("diary")} style={{ marginLeft: "auto", background: ACCENT, border: "none", borderRadius: 99, padding: "6px 20px", fontSize: "0.86rem", fontWeight: 800, color: "#1a160f" }}>
          書く
        </button>
      </div>
    </section>
  );
};

export default DiaryCard;
