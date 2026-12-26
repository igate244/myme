// src/components/hibi/PhotoGalleryPage.tsx — 日記の写真の一覧（2026-12-20 追加、#/photos。日々から開く）
//
// 日記についた写真を新しい月から並べる。押すとその日の日記（日々）へ。
// 写真は何千枚にもなるので、月を少しずつ出す（「もっと見る」）。1枚ずつは画面に入ってから読む（DiaryPhoto）。
import React, { useMemo, useState } from "react";
import SectionHeader from "../SectionHeader";
import DiaryPhoto from "./DiaryPhoto";
import { isVideo } from "../../domain/photos";
import { resolveRef } from "./uploadQueue";
import { useDiary } from "./useDiary";
import { setHibiDate } from "../../navigation";
import { outerStyle, scrollAreaStyle, contentMaxWidth, emptyStateStyle, errorTextStyle, secondaryButtonStyle, chipStyle, TEXT_MAIN, TEXT_MUTED } from "../uiStyles";

const MONTHS_STEP = 12;

interface Month {
  ym: string;
  photos: Array<{ ref: string; date: string }>;
}

/** onPick があれば、写真を1枚選ぶ画面になる（ホームの写真。動画は出さない） */
const PhotoGalleryPage: React.FC<{ onBack: () => void; title?: string; backLabel?: string; onPick?: (ref: string) => void }> = ({ onBack, title = "写真", backLabel = "日記", onPick }) => {
  const diary = useDiary();
  const [shown, setShown] = useState(MONTHS_STEP);
  const [year, setYear] = useState<string | null>(null);

  const picking = Boolean(onPick);
  const months = useMemo(() => {
    const map = new Map<string, Month>();
    const sorted = [...diary.entries].sort((a, b) => b.date.localeCompare(a.date) || a.createdAt - b.createdAt);
    for (const e of sorted) {
      const photos = (e.photos ?? []).filter((ref) => !picking || !isVideo(resolveRef(ref)));
      if (photos.length === 0) continue;
      const ym = e.date.slice(0, 7);
      const m = map.get(ym) ?? { ym, photos: [] };
      for (const ref of photos) m.photos.push({ ref, date: e.date });
      map.set(ym, m);
    }
    return [...map.values()];
  }, [diary.entries, picking]);

  const years = useMemo(() => [...new Set(months.map((m) => m.ym.slice(0, 4)))], [months]);
  const list = year ? months.filter((m) => m.ym.startsWith(year)) : months;
  const total = list.reduce((n, m) => n + m.photos.length, 0);

  const go = (date: string): void => {
    setHibiDate(date);
    onBack();
  };

  return (
    <div style={outerStyle}>
      <SectionHeader title={title} onBack={onBack} backLabel={backLabel}>
        {years.length > 1 && (
          <div style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 2 }}>
            <button type="button" onClick={() => { setYear(null); setShown(MONTHS_STEP); }} style={{ ...chipStyle(year === null), flexShrink: 0 }}>
              すべて
            </button>
            {years.map((y) => (
              <button key={y} type="button" onClick={() => { setYear(y); setShown(MONTHS_STEP); }} style={{ ...chipStyle(year === y), flexShrink: 0 }}>
                {y}
              </button>
            ))}
          </div>
        )}
      </SectionHeader>
      <div style={scrollAreaStyle}>
        <div style={{ width: "100%", maxWidth: contentMaxWidth, paddingBottom: 48 }}>
          {diary.error && <p style={errorTextStyle}>{diary.error}</p>}
          {!diary.loaded ? (
            <p style={emptyStateStyle}>読み込み中…</p>
          ) : list.length === 0 ? (
            <p style={emptyStateStyle}>まだ写真のついた日記がありません</p>
          ) : (
            <>
              <p style={{ margin: "0 0 12px", fontSize: "0.78rem", color: TEXT_MUTED }}>{total.toLocaleString()}枚</p>
              {list.slice(0, shown).map((m) => (
                <section key={m.ym} style={{ marginBottom: 20 }}>
                  <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 8 }}>
                    <span style={{ fontWeight: 800, color: TEXT_MAIN }}>
                      {m.ym.slice(0, 4)}年{Number(m.ym.slice(5))}月
                    </span>
                    <span style={{ fontSize: "0.72rem", color: TEXT_MUTED }}>{m.photos.length}枚</span>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 4 }}>
                    {m.photos.map((p) => (
                      <div key={`${p.date}-${p.ref}`} style={{ position: "relative" }}>
                        <DiaryPhoto fileId={p.ref} size="fill" onTap={() => (onPick ? onPick(p.ref) : go(p.date))} />
                        <span style={{ position: "absolute", left: 4, bottom: 4, fontSize: "0.62rem", color: "#fff", background: "rgba(0,0,0,0.5)", borderRadius: 4, padding: "0 4px", pointerEvents: "none" }}>
                          {Number(p.date.slice(8))}日
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              ))}
              {shown < list.length && (
                <button type="button" onClick={() => setShown((n) => n + MONTHS_STEP)} style={{ ...secondaryButtonStyle, width: "100%" }}>
                  もっと見る
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default PhotoGalleryPage;
