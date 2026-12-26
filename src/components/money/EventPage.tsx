// src/components/money/EventPage.tsx — できごとの合計（6つのうちの5）
// カードは使った日と記録の日がずれることがあるので、日にちだけで決めず、入れる明細を本人が選ぶ。
import React, { useMemo, useState } from "react";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { flowOf, sortMoney, yen, type MoneyRow } from "../../domain/money";
import { compareItems, eventCandidates, eventDefaults, normalizeEvents, type MoneyEvent, type PartOf } from "../../domain/moneyInsight";
import { diaryQ, lifeLogsQ } from "../../store/queries";
import { useLive } from "../../store/useLive";
import { useSaving } from "../../store/useSaving";
import { newId } from "../../utils/id";
import { DANGER_COLOR, errorTextStyle, inputStyle, labelStyle, LINE, primaryButtonStyle, secondaryButtonStyle, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "../uiStyles";
import { Card, hintStyle, InOut, ItemList, md, MoneyRows, OUT_COLOR, textButton, Yen } from "./common";

const NO_ROWS: MoneyRow[] = [];
const isDate = (v: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(v);

const EventForm: React.FC<{ event: MoneyEvent | null; rows: MoneyRow[]; part: PartOf; latest: string; onDone: (id: string) => void; onDelete?: () => void; onCancel?: () => void }> = ({ event, rows, part, latest, onDone, onDelete, onCancel }) => {
  const store = useLifeStore();
  const logs = useLive(lifeLogsQ).data;
  const { saving, error, run } = useSaving();
  const [title, setTitle] = useState(event?.title ?? "");
  const [from, setFrom] = useState(event?.from ?? "");
  const [to, setTo] = useState(event?.to ?? "");
  const [early, setEarly] = useState(false);
  const [asking, setAsking] = useState(false);
  // 自動で選んだものと違うところだけを覚える（日にちを直しても、手で選んだものは残る）
  const [picked, setPicked] = useState<Record<string, boolean>>(() => (event ? Object.fromEntries(event.ids.map((id) => [id, true])) : {}));
  const ready = isDate(from) && isDate(to) && from <= to;
  const auto = useMemo(() => new Set(ready && !event ? eventDefaults(rows, from, to, part) : []), [rows, from, to, part, ready, event]);
  const isOn = (r: MoneyRow): boolean => picked[r.id] ?? auto.has(r.id);
  const list = useMemo(() => {
    if (!ready) return NO_ROWS;
    const near = eventCandidates(rows, from, to, early);
    const shown = new Set(near.map((r) => r.id));
    // 前に選んだもので、日にちの外にあるものも出しておく
    return [...rows.filter((r) => picked[r.id] && !shown.has(r.id)), ...near];
  }, [rows, from, to, early, ready, picked]);
  const chosen = list.filter(isOn);
  const flow = flowOf(chosen);
  const start = rows.reduce((d, r) => (r.date < d ? r.date : d), latest);
  const choices = (logs ?? []).filter((l) => l.date >= start && l.date <= latest);

  const save = async (): Promise<void> => {
    const next: MoneyEvent = { id: event?.id ?? newId(), title: title.trim() || "できごと", from, to, ids: chosen.map((r) => r.id) };
    if (await run(() => store.changeMoneyEvents((all) => normalizeEvents([...all.filter((e) => e.id !== next.id), next])))) onDone(next.id);
  };
  const field: React.CSSProperties = { ...inputStyle, width: "100%", boxSizing: "border-box" };
  return (
    <>
      {!event && choices.length > 0 && (
        <label style={{ display: "block" }}>
          <span style={labelStyle}>年表から選ぶ</span>
          <select
            value=""
            onChange={(e) => {
              const l = choices.find((x) => x.id === e.target.value);
              if (!l) return;
              setTitle(l.title);
              setFrom(l.date);
              setTo(l.date);
            }}
            style={field}
          >
            <option value="">できごとを選ぶ</option>
            {choices.map((l) => (
              <option key={l.id} value={l.id}>
                {l.date.replaceAll("-", "/")}　{l.title}
              </option>
            ))}
          </select>
        </label>
      )}
      <label style={{ display: "block" }}>
        <span style={labelStyle}>名前</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="海の旅行" style={field} />
      </label>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
        <label>
          <span style={labelStyle}>はじまり</span>
          <input
            type="date"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              if (!to || to < e.target.value) setTo(e.target.value);
            }}
            style={field}
          />
        </label>
        <label>
          <span style={labelStyle}>おわり</span>
          <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} style={field} />
        </label>
      </div>
      {ready && (
        <Card title="入れる明細を選ぶ">
          {!early && (
            <button type="button" onClick={() => setEarly(true)} style={{ ...textButton, paddingTop: 0 }}>
              先に予約した分も探す（2か月前まで）
            </button>
          )}
          {list.length === 0 && <p style={hintStyle}>このころの明細が無い。</p>}
          {list.map((r) => (
            <label key={r.id} style={{ display: "flex", gap: 10, alignItems: "center", padding: "9px 0", borderTop: `1px solid ${LINE}` }}>
              <input type="checkbox" checked={isOn(r)} onChange={(e) => setPicked({ ...picked, [r.id]: e.target.checked })} style={{ width: 20, height: 20, flexShrink: 0, accentColor: OUT_COLOR }} />
              <span style={{ width: 38, flexShrink: 0, fontSize: "0.78rem", color: TEXT_MUTED }}>{md(r.date)}</span>
              <span style={{ flex: 1, minWidth: 0, fontSize: "0.86rem", color: TEXT_MAIN, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.name}</span>
              <span style={{ fontSize: "0.86rem", color: TEXT_SUB, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                {r.amount > 0 ? "＋" : ""}
                {yen(Math.abs(r.amount))}
              </span>
            </label>
          ))}
          <p style={hintStyle}>カードは使った日より遅れて記録されることがあるから、2週間あとまで出している。</p>
        </Card>
      )}
      {error && <p style={errorTextStyle}>{error}</p>}
      <button type="button" disabled={!ready || saving} onClick={() => void save()} style={{ ...primaryButtonStyle, opacity: ready ? 1 : 0.5 }}>
        {ready ? `${chosen.length}件・出費 ${yen(flow.out)}円で残す` : "日にちを入れてね"}
      </button>
      {onCancel && (
        <button type="button" onClick={onCancel} style={{ ...secondaryButtonStyle, border: "none", color: TEXT_MUTED }}>
          やめる
        </button>
      )}
      {onDelete && (
        <button type="button" disabled={saving} onClick={() => (asking ? onDelete() : setAsking(true))} style={{ ...secondaryButtonStyle, border: "none", color: DANGER_COLOR }}>
          {asking ? "もう一度押すと消える（明細は消えない）" : "このできごとを消す"}
        </button>
      )}
    </>
  );
};

const EventPage: React.FC<{ event: MoneyEvent | null; rows: MoneyRow[]; part: PartOf; latest: string; onRow: (r: MoneyRow) => void; onDiary: (date: string) => void; onSaved: (id: string) => void; onGone: () => void }> = ({ event, rows, part, latest, onRow, onDiary, onSaved, onGone }) => {
  const store = useLifeStore();
  const { error, run } = useSaving();
  const [editing, setEditing] = useState(false);
  const diary = useLive(diaryQ).data;
  const chosen = useMemo(() => {
    const ids = new Set(event?.ids);
    return sortMoney(rows.filter((r) => ids.has(r.id))).reverse();
  }, [event, rows]);
  if (!event || editing) {
    return (
      <EventForm
        event={event}
        rows={rows}
        part={part}
        latest={latest}
        onDone={(id) => {
          setEditing(false);
          if (!event) onSaved(id);
        }}
        onCancel={event ? () => setEditing(false) : undefined}
        onDelete={event ? () => void run(() => store.changeMoneyEvents((all) => all.filter((e) => e.id !== event.id))).then((ok) => ok && onGone()) : undefined}
      />
    );
  }
  const flow = flowOf(chosen);
  const lost = event.ids.length - chosen.length;
  const days = (diary ?? []).filter((d) => d.date >= event.from && d.date <= event.to && d.text).sort((a, b) => a.date.localeCompare(b.date));
  return (
    <>
      <div style={{ padding: "0 2px", fontSize: "0.86rem", color: TEXT_SUB }}>
        <div style={{ fontSize: "1.1rem", fontWeight: 800, color: TEXT_MAIN, overflowWrap: "anywhere", lineHeight: 1.5 }}>{event.title}</div>
        {event.from.replaceAll("-", "/")}
        {event.to !== event.from && ` 〜 ${md(event.to)}`}
      </div>
      {flow.in > 0 ? (
        <InOut out={flow.out} in={flow.in} />
      ) : (
        <div style={{ padding: "0 2px" }}>
          <div style={{ fontSize: "0.8rem", color: TEXT_MUTED }}>出費</div>
          <Yen value={flow.out} />
        </div>
      )}
      {error && <p style={errorTextStyle}>{error}</p>}
      <Card title="何に使った">
        <ItemList rows={compareItems(chosen, [], "out")} color={OUT_COLOR} />
      </Card>
      <Card title={`明細 ${chosen.length}件`}>
        <MoneyRows rows={chosen} onPick={onRow} />
        {lost > 0 && <p style={hintStyle}>前に選んだうち{lost}件は、取り込み直したときに無くなった。</p>}
      </Card>
      {days.length > 0 && (
        <Card title="このときの日記">
          {days.slice(0, 5).map((d, i) => (
            <button key={d.id} type="button" onClick={() => onDiary(d.date)} style={{ display: "block", width: "100%", textAlign: "left", background: "transparent", border: "none", borderTop: i === 0 ? "none" : `1px solid ${LINE}`, padding: "8px 0", color: TEXT_SUB, fontSize: "0.86rem", lineHeight: 1.7 }}>
              <span style={{ color: TEXT_MUTED, fontSize: "0.78rem", marginRight: 8 }}>{md(d.date)}</span>
              {d.text.length > 90 ? `${d.text.slice(0, 90)}…` : d.text}
            </button>
          ))}
        </Card>
      )}
      <button type="button" onClick={() => setEditing(true)} style={secondaryButtonStyle}>
        直す
      </button>
    </>
  );
};

export default EventPage;
