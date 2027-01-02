// src/components/growth/WorkPage.tsx — 作品1点を大きく。横に払うと前後の作品、押すと拡大して見られる
import React, { useState } from "react";
import { isMovie, opensInDrive, kindsLabel, kindsOf, logText, workNendo, writtenBy, type Work } from "../../domain/growth";
import { useSwipeDays } from "../../hooks/useSwipeDays";
import FullPage from "../FullPage";
import DriveMovieView from "./DriveMovieView";
import VideoPlayer from "./VideoPlayer";
import WorkThumb from "./WorkThumb";
import { KidLine } from "./Kids";
import { kidsIn, whenText, type GrowthChild } from "./growthParts";
import { LINE_2, SURFACE_2, TEXT_MAIN, TEXT_MUTED, TEXT_SUB, secondaryButtonStyle } from "../uiStyles";

type Props = {
  works: Work[];
  id: string;
  /** 開いた1点の1つ目が動画なら、すぐ再生する（タイムラインで動画を押した時） */
  play?: boolean;
  children: GrowthChild[];
  onMove: (id: string) => void;
  /** 「1 / 13」の代わりに出す言葉（○年前のきょう） */
  title?: (w: Work) => string;
  /** 写真を拡大して見る（何枚目か） */
  onZoom: (w: Work, start: number) => void;
  /** 直せる作品だけに「直す」を出す */
  canEdit?: (w: Work) => boolean;
  onEdit?: (w: Work) => void;
  onClose: () => void;
  /** 下に足すもの（ひとことなど） */
  extra?: (w: Work) => React.ReactNode;
  /** 画面のいちばん下に置いておくもの（ひとことを書く欄） */
  footer?: (w: Work) => React.ReactNode;
};

const WorkPage: React.FC<Props> = ({ works, id, play, children, onMove, title, onZoom, canEdit, onEdit, onClose, extra, footer }) => {
  const at = Math.max(0, works.findIndex((w) => w.id === id));
  const w = works[at];
  const [shot, setShot] = useState({ id, n: 0 });
  /** すぐ再生するのは、開いた時の1回だけ */
  const [first, setFirst] = useState(play ? id : null);
  const n = shot.id === id && w ? Math.min(shot.n, Math.max(0, w.photos.length - 1)) : 0;
  const go = (d: 1 | -1): void => {
    const next = works[at + d];
    setFirst(null);
    if (next) onMove(next.id);
  };
  const swipe = useSwipeDays(go);
  if (!w) return null;
  const kids = kidsIn(children, w);
  const foot = footer?.(w);
  const p = w.photos[n];
  const words = w.log && logText(w.log);
  const what = kindsLabel(w.log ? w.log.tags : kindsOf(w));
  const arrow = (d: 1 | -1, text: string, label: string): React.ReactElement => (
    <button type="button" aria-label={label} disabled={!works[at + d]} onClick={() => go(d)} style={{ background: "none", border: "none", color: TEXT_SUB, fontSize: "1.3rem", lineHeight: 1, padding: "6px 12px", opacity: works[at + d] ? 1 : 0.25 }}>
      {text}
    </button>
  );
  return (
    <FullPage
      label="作品"
      fill
      bodyProps={{ ...swipe, style: { touchAction: "pan-y", padding: "0 0 calc(20px + env(safe-area-inset-bottom))" } }}
      header={
        <>
          <button type="button" aria-label="閉じる" onClick={onClose} style={{ background: SURFACE_2, border: "none", color: TEXT_MAIN, width: 38, height: 38, borderRadius: 999, flexShrink: 0 }}>
            ✕
          </button>
          <span style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", fontSize: "0.86rem", color: TEXT_SUB, whiteSpace: "nowrap" }}>
            {(!title || works.length > 1) && arrow(-1, "‹", "前の作品")}
            {title ? <span style={{ fontSize: "0.96rem", fontWeight: 600, color: TEXT_MAIN }}>{title(w)}</span> : `${at + 1} / ${works.length}`}
            {(!title || works.length > 1) && arrow(1, "›", "次の作品")}
          </span>
          {onEdit && (canEdit?.(w) ?? true) ? (
            <button type="button" onClick={() => onEdit(w)} style={{ ...secondaryButtonStyle, border: "none", background: SURFACE_2, borderRadius: 999, padding: "8px 16px", flexShrink: 0 }}>
              直す
            </button>
          ) : (
            <span style={{ width: 38, flexShrink: 0 }} />
          )}
        </>
      }
    >
      {p && isMovie(p) ? (
        <div style={{ flex: "1 1 46vh", minHeight: "min(46vh, 420px)", maxHeight: "68vh", height: "46vh" }}>
          {opensInDrive(p) ? <DriveMovieView key={`${w.id}-${n}`} photo={p} /> : <VideoPlayer key={`${w.id}-${n}`} photo={p.ref} play={first === w.id && n === 0} />}
        </div>
      ) : p ? (
        <button key={`${w.id}-${n}`} type="button" aria-label="拡大して見る" onClick={() => onZoom(w, n)} style={{ display: "block", width: "100%", flex: "1 1 46vh", minHeight: "min(46vh, 420px)", maxHeight: "68vh", padding: 0, border: "none", background: "transparent" }}>
          <WorkThumb photo={p.ref} fit="contain" style={{ background: "transparent" }} />
        </button>
      ) : w.log ? null /* 文だけの記録（くらべる・○年前のきょう から） */ : (
        <p style={{ flex: "1 1 30vh", display: "flex", alignItems: "center", justifyContent: "center", color: TEXT_MUTED, fontSize: "0.86rem" }}>写真がない</p>
      )}
      {p?.type && !isMovie(p) && <p style={{ margin: "8px 0 0", textAlign: "center", fontSize: "0.76rem", color: TEXT_MUTED }}>写真を押すと、元の大きさをドライブで開くよ</p>}
      {w.photos.length > 1 && (
        <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 6, padding: "12px 16px 0" }}>
          {w.photos.map((x, i) => (
            <button key={x.ref} type="button" aria-label={`${i + 1}枚目`} aria-pressed={i === n} onClick={() => {
                setFirst(null);
                setShot({ id: w.id, n: i });
              }} style={{ width: 52, height: 52, padding: 0, borderRadius: 9, overflow: "hidden", background: "transparent", border: `1.5px solid ${i === n ? "#c4a47b" : LINE_2}`, opacity: i === n ? 1 : 0.65 }}>
              <WorkThumb photo={x.ref} movie={isMovie(x)} />
            </button>
          ))}
        </div>
      )}
      <div style={{ padding: "18px 20px 0", overflowWrap: "anywhere" }}>
        <KidLine kids={kids} w={w} nendo={workNendo(w)} style={{ fontSize: "1.04rem" }} />
        <p style={{ margin: "5px 0 0", fontSize: "0.82rem", color: TEXT_MUTED }}>
          {[whenText(kids, w), what].filter(Boolean).join("・")}
          {w.byName && `・${w.log ? writtenBy(w.log) : `${w.byName}が入れた`}`}
        </p>
        {words?.title && <h2 style={{ margin: "16px 0 0", fontSize: "1.2rem", fontWeight: 600, lineHeight: 1.55 }}>{words.title}</h2>}
        {words?.more && <p style={{ margin: "8px 0 0", fontSize: "0.96rem", lineHeight: 1.8, color: TEXT_SUB, whiteSpace: "pre-wrap" }}>{words.more}</p>}
        {w.note && <p style={{ margin: "14px 0 0", paddingLeft: 13, borderLeft: "2px solid rgba(226,195,155,0.32)", fontSize: "0.98rem", lineHeight: 1.75, whiteSpace: "pre-wrap" }}>{w.note}</p>}
        {extra?.(w)}
      </div>
      {foot && (
        // 文を書いている指の動きで、前後の作品へめくれないように
        <div onTouchStart={(e) => e.stopPropagation()} onTouchEnd={(e) => e.stopPropagation()} style={{ position: "sticky", bottom: "calc(-20px - env(safe-area-inset-bottom))", marginTop: "auto", padding: "22px 16px calc(14px + env(safe-area-inset-bottom))", marginBottom: "calc(-20px - env(safe-area-inset-bottom))", background: "linear-gradient(180deg, rgba(13,12,11,0), rgba(13,12,11,0.94) 22px)" }}>
          {foot}
        </div>
      )}
    </FullPage>
  );
};

export default WorkPage;
