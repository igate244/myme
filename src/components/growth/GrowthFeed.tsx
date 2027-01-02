// src/components/growth/GrowthFeed.tsx — 子どもの成長のタイムライン（2026-12-29 本人「上が最新で、写真と文字が同じレベルで見れるといい」）
//
// 記録1つにつきカード1枚。文のカードは中身の高さだけ（2026-12-29 本人「文字は詰めていい、余白が勿体ない」）。左の線に日付と、その子の色の点。
// 日付には、いつも年を付ける（2027-01-03 本人「これが何年なのかがよく分からない！」。見出しは「年度」なので、1〜3月は実際の年とずれる）。
// 2人以上の記録は、名前と年を1行に並べて（入りきらない分は「…」）、色の点とカードの色も人数分。
import React from "react";
import type { GrowthLog } from "../../domain/models";
import { gradeOf, isMovie, kindsLabel, kindsOf, logNendo, logText, nendoOf, photosOf, writtenBy, type GrowthGroup, type WorkPhoto } from "../../domain/growth";
import WorkThumb from "./WorkThumb";
import { Dots } from "./Kids";
import NendoSection, { type Fold } from "./Nendo";
import { ageText, childOf, whoText, type GrowthChild, type WorksEntry } from "./growthParts";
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

const Head: React.FC<{ kids: GrowthChild[]; /** 1人の時の、くわしい年 */ age: string; /** 何人かの時の、名前と年 */ who: string; tags: string; /** 右に出す日付（左の線を出さないとき）。年と月日に分けて、せまい時は2行に */ day?: string[] }> = ({ kids, age, who, tags, day }) => (
  <span style={{ display: "flex", alignItems: "center", gap: 7, height: HEAD, padding: "0 12px", minWidth: 0 }}>
    {day !== undefined && <Dots kids={kids} size={8} />}
    <span style={{ fontSize: "0.84rem", fontWeight: 600, color: TEXT_MAIN, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}>{kids.length > 1 ? who : kids[0].name}</span>
    {kids.length === 1 && <span style={{ fontSize: "0.76rem", color: TEXT_MUTED, whiteSpace: "nowrap", flexShrink: 0 }}>{age}</span>}
    {day && day.length > 0 && (
      <span style={{ marginLeft: "auto", fontSize: "0.78rem", lineHeight: 1.25, color: TEXT_MUTED, textAlign: "right", flexShrink: 99 }}>
        {day.map((x) => (
          <span key={x} style={{ display: "inline-block", whiteSpace: "nowrap" }}>
            {x}
          </span>
        ))}
      </span>
    )}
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

/** 文のカードの色：左上からその子の色。何人かなら、左から順に */
const cardColor = (kids: GrowthChild[]): string =>
  kids.length === 1
    ? `linear-gradient(168deg, ${kids[0].color}24 0%, rgba(33,30,27,0.80) 46%, rgba(25,23,21,0.86) 100%)`
    : `linear-gradient(168deg, rgba(33,30,27,0) 0%, rgba(33,30,27,0.80) 46%, rgba(25,23,21,0.86) 100%), linear-gradient(90deg, ${kids.map((c) => `${c.color}24`).join(", ")})`;

/** 年と月日（「2026年」「11月28日」）。日付が無ければ、分かっている年度だけ */
const dayParts = (date: string | undefined, nendo: number | null | undefined): string[] =>
  date ? [`${Number(date.slice(0, 4))}年`, `${Number(date.slice(5, 7))}月${Number(date.slice(8, 10))}日`] : typeof nendo === "number" ? [`${nendo}年度`] : [];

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
  /** 年度ごとにたためるようにする */
  fold?: Fold;
};

/** 誕生日だけの年度は、数を出さない（「0件」は寂しい） */
const countOf = (g: GrowthGroup): string => {
  const n = g.entries.reduce((sum, e) => sum + (e.type === "works" ? e.works.length : e.type === "log" ? 1 : 0), 0);
  return n ? `${n}件` : "";
};

const GrowthFeed: React.FC<Props> = ({ groups, shown, children, today, onLog, onWorks, onBirth, plain, fold }) => (
  <>
    {groups.map((g, gi) => {
      const list = g.entries.map((e, i) => {
          const kids = e.kids.map((id) => childOf(children, id));
          const nendo = e.type === "log" ? logNendo(e.log) : e.type === "works" ? e.nendo : null;
          const label = e.date ? [`${Number(e.date.slice(5, 7))}/${Number(e.date.slice(8, 10))}`, e.date.slice(0, 4)] : typeof nendo === "number" ? [String(nendo), "年度"] : ["日付", "なし"];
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
              <span style={{ fontSize: "0.68rem", lineHeight: 1.35, color: TEXT_MUTED, textAlign: "right", paddingTop: 11, paddingRight: 19, whiteSpace: "nowrap" }}>
                {label[0]}
                <span style={{ display: "block", fontSize: "0.64rem" }}>{label[1]}</span>
              </span>
                </>
              )}
              <button
                type="button"
                onClick={() => (e.type === "log" ? onLog(e.log) : e.type === "works" ? onWorks(e) : onBirth?.())}
                style={{ display: "block", width: "100%", minWidth: 0, padding: 0, textAlign: "left", color: "inherit", overflow: "hidden", ...card, borderRadius: 18 }}
              >
                {e.type === "birth" ? (
                  <span style={{ display: "block", padding: "10px 14px", fontSize: "0.9rem", fontWeight: 500, ...wrap }}>{plain && <span style={{ color: TEXT_MUTED, marginRight: 9, fontSize: "0.8rem" }}>{dayParts(e.date, null).join("")}</span>}{kids[0].name} 誕生</span>
                ) : (
                  <>
                    <Head
                      kids={kids}
                      age={ageText(kids[0], e, nendo)}
                      who={whoText(kids, e, nendo)}
                      day={plain ? dayParts(e.date, nendo) : undefined}
                      tags={e.type === "log" ? kindsLabel(e.log.tags) : kindsIn(e)}
                    />
                    {e.type === "log" ? <LogBody log={e.log} /> : <WorksBody entry={e} />}
                    {e.type === "log" && photosOf(e.log).length > 0 && <LogShots photos={photosOf(e.log)} />}
                  </>
                )}
              </button>
            </div>
          );
        });
      // 今の年度だけのときは、見出しを出さずにすぐ始める
      if (gi === 0 && g.nendo === nendoOf(today) && (!fold || groups.length === 1)) return <section key="now">{list}</section>;
      return (
        <NendoSection key={g.nendo ?? "none"} nendo={g.nendo} grades={gradesText(shown, g.nendo)} count={countOf(g)} first={gi === 0} years={groups.map((x) => x.nendo)} fold={groups.length > 1 ? fold : undefined}>
          {list}
        </NendoSection>
      );
    })}
  </>
);

export default GrowthFeed;
