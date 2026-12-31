// src/components/growth/GrowthFeed.tsx — 子どもの成長のタイムライン（2026-12-29 本人「上が最新で、写真と文字が同じレベルで見れるといい」）
//
// 記録1つにつきカード1枚。文のカードは中身の高さだけ（2026-12-29 本人「文字は詰めていい、余白が勿体ない」）。左の線に日付と、その子の色の点。
// 2人以上の記録は、名前と年を1行に並べて（入りきらない分は「…」）、色の点とカードの色も人数分。
import React from "react";
import type { GrowthLog } from "../../domain/models";
import { gradeOf, isMovie, kindsLabel, kindsOf, logNendo, logText, nendoOf, photosOf, writtenBy, type GrowthGroup, type WorkPhoto } from "../../domain/growth";
import WorkThumb from "./WorkThumb";
import { Dots } from "./Kids";
import { ageText, childOf, dayText, whoText, type GrowthChild, type WorksEntry } from "./growthParts";
import { LINE_2, TEXT_MAIN, TEXT_MUTED, TEXT_SUB, glass } from "../uiStyles";

const wrap: React.CSSProperties = { overflowWrap: "anywhere", wordBreak: "break-word" };
const HEAD = "2.25rem";
const BODY = "8.75rem";
/** 縦長の写真のカード。横幅いっぱいに出して、上のほうを見せる（全部は押すと見える） */
const TALL = "14rem";
/** 文に付けた写真。横長が1枚・何枚か */
const WIDE = "11.5rem";
const MANY = "10rem";
/** 日付の幅。文字を大きくしても「11/28」が1行で入る */
const DATE = "2.9rem";

const clampLines = (n: number): React.CSSProperties => ({ display: "-webkit-box", WebkitLineClamp: n, WebkitBoxOrient: "vertical", overflow: "hidden" });

const Head: React.FC<{ kids: GrowthChild[]; /** 1人の時の、くわしい年 */ age: string; /** 何人かの時の、名前と年 */ who: string; tags: string; /** 右に出す日付（左の線を出さないとき） */ day?: string }> = ({ kids, age, who, tags, day }) => (
  <span style={{ display: "flex", alignItems: "center", gap: 7, height: HEAD, padding: "0 12px", minWidth: 0 }}>
    {day !== undefined && <Dots kids={kids} size={8} />}
    <span style={{ fontSize: "0.84rem", fontWeight: 600, color: TEXT_MAIN, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}>{kids.length > 1 ? who : kids[0].name}</span>
    {kids.length === 1 && <span style={{ fontSize: "0.76rem", color: TEXT_MUTED, whiteSpace: "nowrap", flexShrink: 0 }}>{age}</span>}
    {day && <span style={{ marginLeft: "auto", fontSize: "0.78rem", color: TEXT_MUTED, whiteSpace: "nowrap", flexShrink: 0 }}>{day}</span>}
    {tags && day === undefined && (
      <span style={{ marginLeft: "auto", fontSize: "0.66rem", color: TEXT_MUTED, background: "rgba(236,230,218,0.06)", borderRadius: 999, padding: "2px 9px", whiteSpace: "nowrap", flexShrink: 0 }}>{tags}</span>
    )}
  </span>
);

/** 文に付けた写真：1枚なら大きく、2枚は横に、3枚からは大きい1枚と小さい2枚 */
const LogShots: React.FC<{ photos: WorkPhoto[] }> = ({ photos }) => {
  const tall = photos[0].w / photos[0].h < 1.15;
  const height = tall && photos.length < 3 ? TALL : photos.length === 1 ? WIDE : MANY;
  const cell = (i: number, style?: React.CSSProperties): React.ReactElement => (
    <span key={photos[i].ref} style={{ position: "relative", display: "block", minWidth: 0, minHeight: 0, ...style }}>
      <WorkThumb photo={photos[i].ref} top={photos[i].w / photos[i].h < 1.15} movie={isMovie(photos[i]) && !(i === 2 && photos.length > 3)} />
      {i === 2 && photos.length > 3 && more(photos.length - 2, "枚")}
    </span>
  );
  return (
    <span style={{ display: "grid", gap: 2, height, gridTemplateColumns: photos.length === 1 ? "minmax(0,1fr)" : photos.length === 2 ? "minmax(0,1fr) minmax(0,1fr)" : "minmax(0,1.7fr) minmax(0,1fr)", gridTemplateRows: photos.length > 2 ? "repeat(2, minmax(0,1fr))" : "minmax(0,1fr)" }}>
      {cell(0, photos.length > 2 ? { gridRow: "span 2" } : undefined)}
      {photos.length > 1 && cell(1)}
      {photos.length > 2 && cell(2)}
    </span>
  );
};

/** 文のカード：1行目を大きく、続きは小さく。入りきらない分は押すと全部 */
const LogBody: React.FC<{ log: GrowthLog }> = ({ log }) => {
  const { title: first, more: rest } = logText(log);
  const more = rest.replace(/\n+/g, " ");
  const long = first.length > 34;
  if (!first) return null;
  return (
    <span style={{ display: "flex", flexDirection: "column", gap: 3, padding: "0 12px 12px", ...wrap }}>
      <span style={{ fontSize: long ? "0.92rem" : "1.06rem", fontWeight: 600, color: TEXT_MAIN, lineHeight: 1.5, ...clampLines(more ? 3 : 4) }}>{first}</span>
      {more && <span style={{ fontSize: "0.8rem", color: TEXT_SUB, lineHeight: 1.55, ...clampLines(2) }}>{more}</span>}
      {log.byName && <span style={{ fontSize: "0.72rem", color: TEXT_MUTED, lineHeight: 1.5 }}>{writtenBy(log)}</span>}
    </span>
  );
};

const more = (n: number, unit = "点"): React.ReactElement => (
  <span style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(13,12,11,0.62)", color: TEXT_MAIN, fontSize: "0.84rem", fontWeight: 600 }}>ほか{n}{unit}</span>
);

/** 写真のカード：1点なら大きく、何点かなら大きい1枚と小さい何枚か */
const WorksBody: React.FC<{ entry: WorksEntry }> = ({ entry }) => {
  const shots = entry.works.filter((w) => w.photos.length > 0);
  if (shots.length === 0) return <span style={{ display: "flex", alignItems: "center", justifyContent: "center", height: BODY, color: TEXT_MUTED, fontSize: "0.8rem" }}>写真がない</span>;
  if (shots.length === 1) {
    const [w] = shots;
    const p = w.photos[0];
    const tall = p.w / p.h < 1.15;
    // 縦長が2枚以上なら、横に2枚ならべる（作文の続き・表と裏）
    const seen = w.photos.slice(0, tall ? 2 : 1);
    return (
      <span style={{ display: "flex", gap: 2, position: "relative", height: tall ? TALL : BODY }}>
        {seen.map((x) => (
          <span key={x.ref} style={{ display: "block", flex: 1, minWidth: 0, height: "100%" }}>
            <WorkThumb photo={x.ref} top={tall} movie={isMovie(x)} />
          </span>
        ))}
        {w.photos.length > seen.length && <Count n={w.photos.length} />}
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
      <WorkThumb photo={shots[i].photos[0].ref} movie={isMovie(shots[i].photos[0])} />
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
            <WorkThumb photo={shots[k + 1].photos[0].ref} movie={isMovie(shots[k + 1].photos[0]) && !(last && hidden > 0)} />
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

const kindsIn = (e: WorksEntry): string => kindsLabel(e.works.flatMap(kindsOf));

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

/** 文のカードの色：左上からその子の色。何人かなら、左から順に */
const cardColor = (kids: GrowthChild[]): string =>
  kids.length === 1
    ? `linear-gradient(168deg, ${kids[0].color}24 0%, rgba(33,30,27,0.80) 46%, rgba(25,23,21,0.86) 100%)`
    : `linear-gradient(168deg, rgba(33,30,27,0) 0%, rgba(33,30,27,0.80) 46%, rgba(25,23,21,0.86) 100%), linear-gradient(90deg, ${kids.map((c) => `${c.color}24`).join(", ")})`;

type Props = {
  groups: GrowthGroup[];
  /** 出ている子（しぼっているときはその子だけ） */
  shown: GrowthChild[];
  children: GrowthChild[];
  today: string;
  onLog: (log: GrowthLog) => void;
  onWorks: (entry: WorksEntry) => void;
  onBirth?: () => void;
  /** 左の線を出さず、日付をカードの中に入れる（家族用のアプリ。文字が大きくても、せまくならない） */
  plain?: boolean;
};

const GrowthFeed: React.FC<Props> = ({ groups, shown, children, today, onLog, onWorks, onBirth, plain }) => (
  <>
    {groups.map((g, gi) => (
      <section key={g.nendo ?? "none"}>
        {/* いちばん上が今の年度のときは、見出しを出さずにすぐ始める */}
        {!(gi === 0 && g.nendo === nendoOf(today)) && <NendoHead nendo={g.nendo} grades={gradesText(shown, g.nendo)} first={gi === 0} />}
        {g.entries.map((e, i) => {
          const kids = e.kids.map((id) => childOf(children, id));
          const nendo = e.type === "log" ? logNendo(e.log) : e.type === "works" ? e.nendo : null;
          const label = e.date ? `${Number(e.date.slice(5, 7))}/${Number(e.date.slice(8, 10))}` : "日付\nなし";
          const birth = e.type === "birth";
          const card: React.CSSProperties = birth
            ? { background: "transparent", border: `1px dashed ${LINE_2}` }
            : e.type === "log"
              ? { ...glass, background: cardColor(kids) }
              : glass;
          return (
            // 遠くの行は描かない（何百件あっても軽いように）
            <div key={e.key} style={{ position: "relative", display: "grid", gridTemplateColumns: plain ? "minmax(0, 1fr)" : `${DATE} minmax(0, 1fr)`, paddingBottom: plain ? 14 : 12, contentVisibility: "auto", containIntrinsicSize: `auto ${birth ? 56 : e.type === "log" ? (photosOf(e.log).length > 0 ? 270 : 104) : 188}px` }}>
              {!plain && (
                <>
              <span aria-hidden="true" style={{ position: "absolute", left: `calc(${DATE} - 9px)`, top: i === 0 ? 18 : 0, bottom: i === g.entries.length - 1 ? 12 : 0, width: 1, background: "rgba(226,195,155,0.18)" }} />
              <span aria-hidden="true" style={{ position: "absolute", left: `calc(${DATE} - 12.5px)`, top: 14, display: "flex", flexDirection: "column", gap: 3, borderRadius: 999, background: "#12100f", boxShadow: "0 0 0 3px #12100f" }}>
                {kids.map((c) => (
                  <span key={c.id} style={{ width: 8, height: 8, borderRadius: 999, background: c.color }} />
                ))}
              </span>
              <span style={{ fontSize: "0.68rem", lineHeight: 1.35, color: TEXT_MUTED, textAlign: "right", paddingTop: 11, paddingRight: 19, whiteSpace: "pre" }}>{label}</span>
                </>
              )}
              <button
                type="button"
                onClick={() => (e.type === "log" ? onLog(e.log) : e.type === "works" ? onWorks(e) : onBirth?.())}
                style={{ display: "block", width: "100%", minWidth: 0, padding: 0, textAlign: "left", color: "inherit", overflow: "hidden", ...card, borderRadius: 18 }}
              >
                {e.type === "birth" ? (
                  <span style={{ display: "block", padding: "10px 14px", fontSize: "0.9rem", fontWeight: 500, ...wrap }}>{plain && <span style={{ color: TEXT_MUTED, marginRight: 9, fontSize: "0.8rem" }}>{dayText(e.date)}</span>}{kids[0].name} 誕生</span>
                ) : (
                  <>
                    <Head
                      kids={kids}
                      age={ageText(kids[0], e, nendo)}
                      who={whoText(kids, e, nendo)}
                      day={plain ? (e.date ? dayText(e.date) : "") : undefined}
                      tags={e.type === "log" ? kindsLabel(e.log.tags) : kindsIn(e)}
                    />
                    {e.type === "log" ? <LogBody log={e.log} /> : <WorksBody entry={e} />}
                    {e.type === "log" && photosOf(e.log).length > 0 && <LogShots photos={photosOf(e.log)} />}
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
