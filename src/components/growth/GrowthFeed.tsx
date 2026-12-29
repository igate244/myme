// src/components/growth/GrowthFeed.tsx — 子どもの成長のタイムライン（2026-12-29 本人「上が最新で、写真と文字が同じレベルで見れるといい」）
//
// 記録1つにつきカード1枚。写真も文も同じ高さ。左の線に日付と、その子の色の点。
import React from "react";
import type { GrowthLog } from "../../domain/models";
import { WORK_KINDS, gradeOf, nendoOf, type GrowthGroup } from "../../domain/growth";
import { formatExactAge } from "../../utils/dateUtils";
import { growthTag } from "../kiroku/common";
import WorkThumb from "./WorkThumb";
import { ageText, childOf, type GrowthChild, type WorksEntry } from "./growthParts";
import { LINE_2, TEXT_MAIN, TEXT_MUTED, TEXT_SUB, glass } from "../uiStyles";

const wrap: React.CSSProperties = { overflowWrap: "anywhere", wordBreak: "break-word" };
const HEAD = "2.25rem";
const BODY = "8.75rem";
/** 日付の幅。文字を大きくしても「11/28」が1行で入る */
const DATE = "2.9rem";

const clampLines = (n: number): React.CSSProperties => ({ display: "-webkit-box", WebkitLineClamp: n, WebkitBoxOrient: "vertical", overflow: "hidden" });

const Head: React.FC<{ child: GrowthChild; age: string; tags: string }> = ({ child, age, tags }) => (
  <span style={{ display: "flex", alignItems: "center", gap: 7, height: HEAD, padding: "0 12px", minWidth: 0 }}>
    <span style={{ fontSize: "0.84rem", fontWeight: 600, color: TEXT_MAIN, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}>{child.name}</span>
    <span style={{ fontSize: "0.76rem", color: TEXT_MUTED, whiteSpace: "nowrap", flexShrink: 0 }}>{age}</span>
    {tags && (
      <span style={{ marginLeft: "auto", fontSize: "0.66rem", color: TEXT_MUTED, background: "rgba(236,230,218,0.06)", borderRadius: 999, padding: "2px 9px", whiteSpace: "nowrap", flexShrink: 0 }}>{tags}</span>
    )}
  </span>
);

/** 文のカード：1行目を大きく、続きは小さく。入りきらない分は押すと全部 */
const LogBody: React.FC<{ log: GrowthLog }> = ({ log }) => {
  const [first, ...rest] = log.content.trim().split("\n");
  const more = rest.join(" ").trim();
  const long = first.length > 34;
  return (
    <span style={{ display: "flex", flexDirection: "column", justifyContent: "center", gap: 5, height: BODY, padding: "0 16px 14px", ...wrap }}>
      <span style={{ fontSize: long ? "0.92rem" : "1.06rem", fontWeight: 600, color: TEXT_MAIN, lineHeight: 1.5, ...clampLines(more ? 3 : 4) }}>{first}</span>
      {more && <span style={{ fontSize: "0.8rem", color: TEXT_SUB, lineHeight: 1.55, ...clampLines(2) }}>{more}</span>}
    </span>
  );
};

const more = (n: number): React.ReactElement => (
  <span style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(13,12,11,0.62)", color: TEXT_MAIN, fontSize: "0.84rem", fontWeight: 600 }}>ほか{n}点</span>
);

/** 写真のカード：1点なら大きく、何点かなら大きい1枚と小さい何枚か */
const WorksBody: React.FC<{ entry: WorksEntry }> = ({ entry }) => {
  const shots = entry.works.filter((w) => w.photos.length > 0);
  if (shots.length === 0) return <span style={{ display: "flex", alignItems: "center", justifyContent: "center", height: BODY, color: TEXT_MUTED, fontSize: "0.8rem" }}>写真がない</span>;
  if (shots.length === 1) {
    const [w] = shots;
    const p = w.photos[0];
    // 縦長の絵は、切ると何の絵か分からなくなるので全部見せる
    if (p.w / p.h < 1.15) {
      const shownPhotos = w.photos.slice(0, w.note ? 1 : 2);
      return (
        <span style={{ display: "flex", justifyContent: w.note ? "flex-start" : "center", gap: 3, height: BODY, background: "rgba(0,0,0,0.2)" }}>
          {shownPhotos.map((x, i) => (
            <span key={x.ref} style={{ position: "relative", display: "block", height: "100%", width: `calc(${BODY} * ${Math.min(1.15, x.w / x.h)})`, minWidth: 0, flexShrink: w.note ? 0 : 1 }}>
              <WorkThumb photo={x.ref} fit="contain" style={{ background: "transparent" }} />
              {i === shownPhotos.length - 1 && w.photos.length > shownPhotos.length && <Count n={w.photos.length} />}
            </span>
          ))}
          {w.note && (
            <span style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", padding: "0 14px 6px", color: TEXT_MAIN, fontSize: "0.88rem", lineHeight: 1.6, ...wrap }}>
              <span style={clampLines(5)}>{w.note}</span>
            </span>
          )}
        </span>
      );
    }
    return (
      <span style={{ display: "block", position: "relative", height: BODY }}>
        <WorkThumb photo={p.ref} />
        {w.photos.length > 1 && <Count n={w.photos.length} />}
        {w.note && (
          <span style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: "26px 14px 9px", background: "linear-gradient(180deg, transparent, rgba(13,12,11,0.82))", color: TEXT_MAIN, fontSize: "0.82rem", lineHeight: 1.45, ...wrap }}>
            <span style={clampLines(2)}>{w.note}</span>
          </span>
        )}
      </span>
    );
  }
  const cell = (i: number, style: React.CSSProperties = {}): React.ReactElement => (
    <span key={shots[i].id} style={{ position: "relative", display: "block", minWidth: 0, minHeight: 0, ...style }}>
      <WorkThumb photo={shots[i].photos[0].ref} />
    </span>
  );
  const small = Math.min(shots.length - 1, shots.length === 3 ? 2 : 4);
  const cols = small > 2 ? 2 : 1;
  const hidden = shots.length - 1 - small;
  return (
    <span style={{ display: "grid", gap: 2, height: BODY, gridTemplateColumns: small === 1 ? "minmax(0,1fr) minmax(0,1fr)" : cols === 1 ? "minmax(0,1.5fr) minmax(0,1fr)" : "minmax(0,1.45fr) minmax(0,1fr) minmax(0,1fr)", gridTemplateRows: small === 1 ? "minmax(0,1fr)" : "repeat(2, minmax(0,1fr))" }}>
      {cell(0, small === 1 ? {} : { gridRow: "span 2" })}
      {Array.from({ length: small }, (_, k) => {
        const last = k === small - 1;
        // 小さい枠が奇数のときは、最後の1枚を横に広げてすきまを作らない
        const wide = small === 3 && last ? { gridColumn: "span 2" } : {};
        return (
          <span key={shots[k + 1].id} style={{ position: "relative", display: "block", minWidth: 0, minHeight: 0, ...wide }}>
            <WorkThumb photo={shots[k + 1].photos[0].ref} />
            {last && hidden > 0 && more(hidden + 1)}
          </span>
        );
      })}
    </span>
  );
};

/** 写真が何枚もある作品の印 */
export const Count: React.FC<{ n: number }> = ({ n }) => (
  <span style={{ position: "absolute", right: 6, bottom: 6, fontSize: "0.64rem", color: "#fff", background: "rgba(0,0,0,0.58)", borderRadius: 6, padding: "1px 7px", pointerEvents: "none" }}>{n}枚</span>
);

const kindsOf = (e: WorksEntry): string => WORK_KINDS.filter((k) => e.works.some((w) => w.kind === k.id)).map((k) => k.label).join("・");

/** その年度の、それぞれの学年（「花子 小3・太郎 年中」。1人だけのときは学年だけ） */
export const gradesText = (children: GrowthChild[], nendo: number | null): string =>
  nendo === null
    ? ""
    : children
        .flatMap((c) => {
          const g = gradeOf(c.birthDate, nendo);
          return g ? [children.length === 1 ? g : `${c.name} ${g}`] : [];
        })
        .join("・");

export const NendoHead: React.FC<{ nendo: number | null; grades: string; count?: string; first?: boolean }> = ({ nendo, grades, count, first }) => (
  <h2 style={{ display: "flex", alignItems: "baseline", gap: 9, margin: first ? "0 2px 9px" : "20px 2px 9px", fontSize: "1rem", fontWeight: 600, color: TEXT_MAIN, minWidth: 0 }}>
    <span style={{ whiteSpace: "nowrap" }}>{nendo === null ? "時期が分からない" : `${nendo}年度`}</span>
    <span style={{ fontSize: "0.75rem", fontWeight: 400, color: TEXT_MUTED, minWidth: 0, ...wrap }}>{grades}</span>
    {count && <span style={{ marginLeft: "auto", fontSize: "0.75rem", fontWeight: 400, color: TEXT_MUTED, whiteSpace: "nowrap" }}>{count}</span>}
  </h2>
);

type Props = {
  groups: GrowthGroup[];
  /** 出ている子（しぼっているときはその子だけ） */
  shown: GrowthChild[];
  children: GrowthChild[];
  today: string;
  onLog: (log: GrowthLog) => void;
  onWorks: (entry: WorksEntry) => void;
  onBirth?: () => void;
};

const GrowthFeed: React.FC<Props> = ({ groups, shown, children, today, onLog, onWorks, onBirth }) => (
  <>
    {groups.map((g, gi) => (
      <section key={g.nendo ?? "none"}>
        {/* いちばん上が今の年度のときは、見出しを出さずにすぐ始める */}
        {!(gi === 0 && g.nendo === nendoOf(today)) && <NendoHead nendo={g.nendo} grades={gradesText(shown, g.nendo)} first={gi === 0} />}
        {g.entries.map((e, i) => {
          const child = childOf(children, e.childId);
          const label = e.date ? `${Number(e.date.slice(5, 7))}/${Number(e.date.slice(8, 10))}` : "日付\nなし";
          const birth = e.type === "birth";
          const card: React.CSSProperties = birth
            ? { background: "transparent", border: `1px dashed ${LINE_2}` }
            : e.type === "log"
              ? { ...glass, background: `linear-gradient(168deg, ${child.color}24 0%, rgba(33,30,27,0.80) 46%, rgba(25,23,21,0.86) 100%)` }
              : glass;
          return (
            // 遠くの行は描かない（何百件あっても軽いように）
            <div key={e.key} style={{ position: "relative", display: "grid", gridTemplateColumns: `${DATE} minmax(0, 1fr)`, paddingBottom: 12, contentVisibility: "auto", containIntrinsicSize: `auto ${birth ? 56 : 188}px` }}>
              <span aria-hidden="true" style={{ position: "absolute", left: `calc(${DATE} - 9px)`, top: i === 0 ? 18 : 0, bottom: i === g.entries.length - 1 ? 12 : 0, width: 1, background: "rgba(226,195,155,0.18)" }} />
              <span aria-hidden="true" style={{ position: "absolute", left: `calc(${DATE} - 12.5px)`, top: 14, width: 8, height: 8, borderRadius: 999, background: child.color, boxShadow: "0 0 0 3px #12100f" }} />
              <span style={{ fontSize: "0.68rem", lineHeight: 1.35, color: TEXT_MUTED, textAlign: "right", paddingTop: 11, paddingRight: 19, whiteSpace: "pre" }}>{label}</span>
              <button
                type="button"
                onClick={() => (e.type === "log" ? onLog(e.log) : e.type === "works" ? onWorks(e) : onBirth?.())}
                style={{ display: "block", width: "100%", minWidth: 0, padding: 0, textAlign: "left", color: "inherit", overflow: "hidden", ...card, borderRadius: 18 }}
              >
                {e.type === "birth" ? (
                  <span style={{ display: "block", padding: "10px 14px", fontSize: "0.9rem", fontWeight: 500, ...wrap }}>{child.name} 誕生</span>
                ) : (
                  <>
                    <Head
                      child={child}
                      age={e.type === "log" ? formatExactAge(child.birthDate, e.date) : ageText(child, e, e.nendo)}
                      tags={e.type === "log" ? e.log.tags.map((t) => growthTag(t).label).join("・") : kindsOf(e)}
                    />
                    {e.type === "log" ? <LogBody log={e.log} /> : <WorksBody entry={e} />}
                  </>
                )}
              </button>
            </div>
          );
        })}
      </section>
    ))}
  </>
);

export default GrowthFeed;
