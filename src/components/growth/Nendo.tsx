// src/components/growth/Nendo.tsx — 年度の見出しと、たたむ動き・しぼりこみの段（MYME と sukulog で同じ）
//
// 2027-01-02 本人「年ごとにたためたりフィルターかけたりできるか」。見出しを押すと、その年度だけがたたまれる。
// たたんだ年度は、この端末に覚えておく（記録には何も書かない）。年度でしぼっている間は、たたんでいても出す。
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MARKS, NO_FILTER, WORK_KINDS, filterLogs, filterWorks, gradeOf, kindsOf, nendosOf, photosOf, type GrowthFilter, type Work } from "../../domain/growth";
import type { GrowthLog } from "../../domain/models";
import type { GrowthChild } from "./growthParts";
import { LINE_2, TEXT_MAIN, TEXT_MUTED, chipStyle, fixedHeaderStyle } from "../uiStyles";

const KEY = "growth.folded";
type Year = number | null;
const read = (): string[] => {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
};

export interface Fold {
  has: (n: Year) => boolean;
  toggle: (n: Year) => void;
  /** 出ている年度を、全部たたむ・全部ひらく */
  all: (list: Year[], shut: boolean) => void;
  /** 残した・直した記録の年度をひらく（残したのに見えない、とならないように） */
  show: (list: Year[]) => void;
}
export const useFold = (): Fold => {
  const [shut, setShut] = useState(read);
  const change = useCallback((fn: (cur: string[]) => string[]): void => {
    setShut((cur) => {
      const next = fn(cur);
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        /* 覚えておけなくても、たたむことはできる */
      }
      return next;
    });
  }, []);
  return useMemo(
    () => ({
      has: (n) => shut.includes(String(n)),
      toggle: (n) => change((cur) => (cur.includes(String(n)) ? cur.filter((x) => x !== String(n)) : [...cur, String(n)])),
      all: (list, close) => change((cur) => [...cur.filter((x) => !list.some((n) => String(n) === x)), ...(close ? list.map(String) : [])]),
      show: (list) => change((cur) => cur.filter((x) => !list.some((n) => String(n) === x))),
    }),
    [shut, change],
  );
};

/** 止まっている間だけ、上の段と同じ地を敷く（左右の端まで） */
const stuckStyle = (on: boolean, top: number): React.CSSProperties => ({
  position: "sticky",
  top: top - 1,
  zIndex: 50,
  ...(on ? { background: fixedHeaderStyle.background, backdropFilter: fixedHeaderStyle.backdropFilter, WebkitBackdropFilter: fixedHeaderStyle.WebkitBackdropFilter, boxShadow: "-16px 0 0 rgba(13,12,11,0.84), 16px 0 0 rgba(13,12,11,0.84)" } : {}),
});
/** 止まる見出しは、いつも1行（右の文字が変わっても、高さが変わらないように） */
const oneLine: React.CSSProperties = { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" };
const wrap: React.CSSProperties = { overflowWrap: "anywhere", wordBreak: "break-word" };

/** 上に止まっている見出しの、今の様子。top：上の段の高さ、when：いま上に見えている行の「2026年10月」 */
interface Stuck {
  top: number;
  on: boolean;
  when: string;
}
const TOP_BAR = "[data-top-bar]";
/** 送っている間、見出しを上の段（data-top-bar）のすぐ下に止める。行に data-when があれば、いちばん上の行のものを読む */
const useStuck = (on: boolean, box: React.RefObject<HTMLElement | null>, head: React.RefObject<HTMLElement | null>): Stuck => {
  const [now, setNow] = useState<Stuck>({ top: 0, on: false, when: "" });
  useEffect(() => {
    const bar = document.querySelector(TOP_BAR);
    if (!on || !bar) return;
    let frame = 0;
    const look = (): void => {
      frame = 0;
      const el = box.current;
      if (!el) return;
      const top = Math.round(bar.getBoundingClientRect().height);
      const b = el.getBoundingClientRect();
      const stuck = b.top < top - 1 && b.bottom > top;
      const edge = top + (head.current?.offsetHeight ?? 0);
      const row = stuck ? [...el.querySelectorAll<HTMLElement>("[data-when]")].find((x) => x.getBoundingClientRect().bottom > edge + 8) : undefined;
      const when = row?.dataset.when ?? "";
      setNow((cur) => (cur.top === top && cur.on === stuck && cur.when === when ? cur : { top, on: stuck, when }));
    };
    const later = (): void => void (frame ||= requestAnimationFrame(look));
    later();
    const ro = new ResizeObserver(later);
    ro.observe(bar);
    window.addEventListener("scroll", later, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      window.removeEventListener("scroll", later);
    };
  }, [on, box, head]);
  return now;
};

/** 年度1つ。stick：送っても見出しを上に残す（1つずつに日付が無い、写真だけのページ）。fold があれば、見出しを押してたためる。years：出ている年度の全部（いちばん上の見出しに「全部たたむ」を出す） */
const NendoSection: React.FC<{ nendo: Year; grades: string; /** 「12点」 */ count: string; /** 数をいつも出す。無ければ、たたんだ時だけ */ counted?: boolean; first: boolean; years: Year[]; fold?: Fold; stick?: boolean; children: React.ReactNode }> = ({ nendo, grades, count, counted, first, years, fold, stick, children }) => {
  const shut = fold?.has(nendo) ?? false;
  const box = useRef<HTMLElement>(null);
  const bar = useRef<HTMLHeadingElement>(null);
  const now = useStuck(stick === true && !shut, box, bar);
  const stuck = now.on && !shut;
  const toggle = (): void => {
    // 上に止まっている見出しを押してたたむ時は、その年度の頭へ戻ってから（下の年度が飛んで来ないように）
    if (stuck && box.current) window.scrollBy(0, box.current.getBoundingClientRect().top - now.top);
    fold?.toggle(nendo);
  };
  const allShut = fold !== undefined && years.every(fold.has);
  const head = (
    <>
      <span style={{ whiteSpace: "nowrap" }}>{nendo === null ? "時期が分からない" : `${nendo}年度`}</span>
      <span style={{ fontSize: "0.75rem", fontWeight: 400, color: TEXT_MUTED, minWidth: 0, ...(stick ? oneLine : wrap) }}>{grades}</span>
      {(counted || shut || (stuck && now.when)) && <span style={{ marginLeft: "auto", fontSize: "0.75rem", fontWeight: 400, color: TEXT_MUTED, whiteSpace: "nowrap" }}>{(stuck && now.when) || count}</span>}
    </>
  );
  const line: React.CSSProperties = { display: "flex", alignItems: "baseline", gap: 9, fontSize: "1rem", fontWeight: 600, color: TEXT_MAIN, minWidth: 0 };
  return (
    <section ref={box}>
      {!fold ? (
        <h2 ref={bar} style={{ ...line, margin: first ? "0 2px 9px" : "20px 2px 9px", ...(stick ? stuckStyle(stuck, now.top) : {}) }}>{head}</h2>
      ) : (
        <>
          {first && years.length > 2 && (
            <div style={{ display: "flex", justifyContent: "flex-end", margin: "-6px 0 0" }}>
              <button type="button" onClick={() => fold.all(years, !allShut)} style={{ background: "none", border: "none", padding: "6px 2px", fontSize: "0.75rem", color: TEXT_MUTED }}>
                {allShut ? "全部ひらく" : "全部たたむ"}
              </button>
            </div>
          )}
          <h2 ref={bar} style={{ margin: first ? "0 0 5px" : shut ? "4px 0 5px" : "12px 0 5px", fontSize: "1rem", ...(stick && !shut ? stuckStyle(stuck, now.top) : {}) }}>
            <button type="button" aria-expanded={!shut} onClick={toggle} style={{ ...line, width: "100%", minHeight: 40, padding: "6px 2px", textAlign: "left", background: "none", border: "none", ...(shut ? { borderBottom: `1px solid ${LINE_2}` } : null) }}>
              <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke={TEXT_MUTED} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0, transform: shut ? "rotate(-90deg)" : "none" }}>
                <path d="M2 4l4 4 4-4" />
              </svg>
              {head}
            </button>
          </h2>
        </>
      )}
      {!shut && children}
    </section>
  );
};
export default NendoSection;

const TAGS = [...MARKS, { id: "other", label: "その他" }];
const tagged = (id: string, works: Work[], logs: GrowthLog[]): boolean => works.some((w) => kindsOf(w).includes(id)) || logs.some((g) => (g.tags as string[]).includes(id));
const withPhotos = (logs: GrowthLog[]): GrowthLog[] => logs.filter((g) => photosOf(g).length > 0);
/** 写真のページで使えるしぼりこみ：作品の種類と、写真のある記録に付いた印 */
export const onPhotos = (id: string, works: Work[], logs: GrowthLog[]): boolean => WORK_KINDS.some((k) => k.id === id) || tagged(id, works, withPhotos(logs));

type FilterProps = { filter: GrowthFilter; works: Work[]; logs: GrowthLog[]; /** しぼっている子。年度を学年で言う */ child: GrowthChild | undefined; photosOnly: boolean; /** 年度では選ばない（くらべる：学年で選ぶ） */ noYear?: boolean; onChange: (f: GrowthFilter) => void };

/** いつの・印。だれのは、上の名前の段で選ぶ */
export const FilterRow: React.FC<FilterProps> = ({ filter, works, logs, child, photosOnly, noYear, onChange }) => {
  /** 選べる年度。選んでいる年度は、子を変えて記録が無くなっても残す（外せるように） */
  const years = useMemo(() => {
    const one = { ...NO_FILTER, child: filter.child };
    const list = nendosOf(filterLogs(photosOnly ? withPhotos(logs) : logs, one), filterWorks(photosOnly ? works.filter((w) => w.photos.length > 0) : works, one));
    return filter.nendo === null || list.includes(filter.nendo) ? list : [...list, filter.nendo].sort((a, b) => b - a);
  }, [logs, works, photosOnly, filter.child, filter.nendo]);
  const tags = TAGS.filter((t) => (photosOnly ? onPhotos(t.id, works, logs) : t.id !== "other" || tagged("other", works, logs)));
  // 選んだものは先頭に（横に送らなくても、何でしぼっているか見える）
  const chips = [...tags.filter((t) => t.id === filter.tag), ...tags.filter((t) => t.id !== filter.tag)];
  const label = (n: number): string => {
    const g = child && gradeOf(child.birthDate, n);
    return g ? `${g}（${n}年度）` : `${n}年度`;
  };
  const on = filter.nendo !== null;
  /** 1年度ぶんしか無い子を選んでも、ほかの子にあれば出しておく（段の形が変わらないように） */
  const pick = useMemo(() => nendosOf(logs, works).length > 1, [logs, works]);
  return (
    <div data-side-scroll style={{ display: "flex", gap: 6, alignItems: "center", overflowX: "auto", margin: "-2px -16px 0", padding: "0 16px 2px", scrollbarWidth: "none" }}>
      {!noYear && ((pick && years.length > 0) || on) && (
        <span style={{ position: "relative", flexShrink: 0, display: "inline-flex" }}>
          <select aria-label="いつの" value={filter.nendo ?? ""} onChange={(e) => onChange({ ...filter, nendo: e.target.value === "" ? null : Number(e.target.value) })} style={{ ...chipStyle(on), appearance: "none", fontFamily: "inherit", paddingRight: 27, outlineOffset: 1 }}>
            <option value="">全部の年度</option>
            {years.map((n) => (
              <option key={n} value={n}>
                {label(n)}
              </option>
            ))}
          </select>
          <svg width="9" height="9" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ position: "absolute", right: 11, top: "50%", marginTop: -4, color: TEXT_MUTED, pointerEvents: "none" }}>
            <path d="M2 4l4 4 4-4" />
          </svg>
        </span>
      )}
      {chips.map((t) => (
        <button key={t.id} type="button" aria-pressed={filter.tag === t.id} onClick={() => onChange({ ...filter, tag: filter.tag === t.id ? null : t.id })} style={{ ...chipStyle(filter.tag === t.id), flexShrink: 0 }}>
          {t.label}
        </button>
      ))}
    </div>
  );
};
