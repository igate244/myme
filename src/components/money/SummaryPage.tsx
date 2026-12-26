// src/components/money/SummaryPage.tsx — 1年のまとめ（6つのうちの6）と、年表に出すかどうか
import React, { useMemo } from "react";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { yen, type MoneyRow } from "../../domain/money";
import { normalizeYears, outOf, summarize, type Compared, type PartOf } from "../../domain/moneyInsight";
import { moneyOnTimelineQ } from "../../store/queries";
import { useLive } from "../../store/useLive";
import { useSaving } from "../../store/useSaving";
import { errorTextStyle, LINE, primaryButtonStyle, secondaryButtonStyle, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import { Card, gapText, hintStyle, InOut, MoneyRows, PartList } from "./common";

const Lines: React.FC<{ rows: Array<[string, string]> }> = ({ rows }) => (
  <>
    {rows.map(([k, v], i) => (
      <div key={k} style={{ display: "flex", gap: 10, justifyContent: "space-between", padding: "7px 0", fontSize: "0.86rem", borderTop: i === 0 ? "none" : `1px solid ${LINE}` }}>
        <span style={{ color: TEXT_MAIN, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{k}</span>
        <span style={{ color: TEXT_SUB, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{v}</span>
      </div>
    ))}
  </>
);
const gaps = (list: Compared[]): Array<[string, string]> => list.map((c) => [c.name, `${c.value > c.prev ? "＋" : "−"}${yen(Math.abs(c.value - c.prev))}円`]);

const SummaryPage: React.FC<{ year: number; until: string | null; rows: MoneyRow[]; prev: MoneyRow[] | null; part: PartOf; usual: number | null; onRow: (r: MoneyRow) => void }> = ({ year, until, rows, prev, part, usual, onRow }) => {
  const store = useLifeStore();
  const years = useLive(moneyOnTimelineQ).data;
  const { saving, error, run } = useSaving();
  const s = useMemo(() => summarize(rows, prev, part), [rows, prev, part]);
  const on = years?.includes(year) ?? false;
  return (
    <>
      <InOut out={outOf(s.parts)} in={s.parts.in} />
      <div style={{ padding: "0 2px", fontSize: "0.86rem", color: TEXT_SUB }}>
        {until && <div>{until}までの分</div>}
        {s.prev && <div>出費は{gapText(outOf(s.parts), outOf(s.prev), until !== null)}</div>}
        {usual !== null && <div>ふだんのお金は、月に{yen(Math.round(usual / 1000) * 1000)}円くらい</div>}
      </div>
      <Card title="出費の中身">
        <PartList parts={s.parts} />
      </Card>
      {s.big.length > 0 && (
        <Card title="大きかった3つ">
          <MoneyRows rows={s.big} onPick={onRow} />
        </Card>
      )}
      {s.shops.length > 0 && (
        <Card title="よく使った所">
          <Lines rows={s.shops.map((x) => [x.name, `${x.count}回・${yen(x.value)}円`])} />
        </Card>
      )}
      {s.up.length > 0 && (
        <Card title="去年から増えた出費">
          <Lines rows={gaps(s.up)} />
        </Card>
      )}
      {s.down.length > 0 && (
        <Card title="去年から減った出費">
          <Lines rows={gaps(s.down)} />
        </Card>
      )}
      <div>
        <button
          type="button"
          disabled={saving || years === undefined}
          onClick={() => void run(() => store.changeMoneyYears((list) => normalizeYears(on ? list.filter((y) => y !== year) : [...list, year])))}
          style={{ ...(on ? secondaryButtonStyle : primaryButtonStyle), width: "100%" }}
        >
          {on ? `年表の${year}年から外す` : `年表の${year}年に出す`}
        </button>
        <p style={{ ...hintStyle, color: TEXT_MUTED }}>{on ? "年表のその年の見出しの下に出ている。押すとこのまとめが開く。" : "年表のその年の見出しの下に、出費と収入が1行で出る。"}</p>
        {error && <p style={errorTextStyle}>{error}</p>}
      </div>
    </>
  );
};

export default SummaryPage;
