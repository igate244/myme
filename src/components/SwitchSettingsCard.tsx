// src/components/SwitchSettingsCard.tsx — 設定：日ごとのスイッチ4つの枠（domain/switches.ts）
//
// 名前は、日記とホームのスイッチの中にそのまま出る。名前の例は出さない。
import React, { useState } from "react";
import { useLifeStore } from "../domain/LifeStoreContext";
import { fixTheme, NAME_MAX, newTheme, onCount, pastThemes, putTheme, SLOTS, themeAt, type DaySwitches, type Theme } from "../domain/switches";
import { useToday } from "../hooks/useToday";
import { daySwitchesQ } from "../store/queries";
import { useLive } from "../store/useLive";
import { useSaving } from "../store/useSaving";
import { cardStyle, errorTextStyle, inputStyle, LINE, secondaryButtonStyle, TEXT_MAIN, TEXT_MUTED, TEXT_SUB } from "./uiStyles";

const act: React.CSSProperties = { ...secondaryButtonStyle, width: "100%", textAlign: "left", padding: "10px 14px" };
const note: React.CSSProperties = { display: "block", marginTop: 2, fontSize: "0.72rem", fontWeight: 400, color: TEXT_MUTED };
const cut: React.CSSProperties = { flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };

const Edit: React.FC<{ theme: Theme | null; past: { theme: Theme; days: number }[]; onFix: (name: string) => void; onNew: (name: string) => void; onPut: (id: number) => void }> = ({ theme, past, onFix, onNew, onPut }) => {
  const [text, setText] = useState(theme?.name ?? "");
  const name = text.trim();
  const ready = name !== "" && name !== theme?.name;
  const look = { ...act, opacity: ready ? 1 : 0.5 };
  return (
    <div style={{ display: "grid", gap: 10, padding: "2px 0 16px" }}>
      <input aria-label="名前" placeholder="名前" value={text} maxLength={NAME_MAX} autoComplete="off" onChange={(e) => setText(e.target.value)} style={inputStyle} />
      {theme === null ? (
        <button type="button" disabled={!ready} onClick={() => onNew(name)} style={look}>この名前で使う</button>
      ) : (
        <>
          <button type="button" disabled={!ready} onClick={() => onFix(name)} style={look}>名前だけ直す<span style={note}>今までの記録がそのまま続く</span></button>
          <button type="button" disabled={!ready} onClick={() => onNew(name)} style={look}>別のテーマに変える<span style={note}>前の記録は分けて残す。今日からは新しいテーマ</span></button>
        </>
      )}
      {past.length > 0 && (
        <div>
          <div style={{ fontSize: "0.72rem", color: TEXT_MUTED, marginBottom: 4 }}>前のテーマに戻す</div>
          {past.map(({ theme: t, days }) => (
            <button key={t.id} type="button" aria-label={`前のテーマ ${t.name} に戻す`} onClick={() => onPut(t.id)} style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", minHeight: 42, padding: 0, background: "transparent", border: "none", textAlign: "left" }}>
              <span style={{ ...cut, fontSize: "0.84rem", color: TEXT_SUB }}>{t.name}</span>
              <span style={{ fontSize: "0.74rem", color: TEXT_MUTED }}>オン {days}日</span>
            </button>
          ))}
        </div>
      )}
      {theme && <button type="button" onClick={() => onPut(0)} style={{ justifySelf: "start", padding: "10px 2px", background: "transparent", border: "none", fontSize: "0.76rem", color: TEXT_MUTED }}>この枠を使わない（記録は残る）</button>}
    </div>
  );
};

const SwitchSettingsCard: React.FC = () => {
  const store = useLifeStore();
  const today = useToday();
  const { error, run } = useSaving();
  const { data } = useLive(daySwitchesQ);
  const [open, setOpen] = useState<number | null>(null);
  const save = (fn: (s: DaySwitches) => DaySwitches): void => void run(() => store.changeSwitches(fn)).then((ok) => ok && setOpen(null));
  return (
    <div style={{ ...cardStyle, margin: "16px 0 0", padding: "16px 16px 8px" }}>
      <div style={{ color: TEXT_MAIN, fontWeight: 700, fontSize: "0.95rem" }}>日ごとのスイッチ</div>
      <p style={{ margin: "4px 0 10px", fontSize: "0.78rem", lineHeight: 1.7, color: TEXT_SUB }}>4つまで、いつでも変えられる。名前は日記とホームに出る。AIには送らない。</p>
      {data && SLOTS.map((i) => {
        const theme = themeAt(data, i, today);
        const wide = open === i;
        return (
          <div key={i} role="group" aria-label={`スイッチ${i + 1}`} style={{ borderTop: `1px solid ${LINE}` }}>
            <button type="button" aria-expanded={wide} aria-label={`スイッチ${i + 1} ${theme?.name ?? "空き"}`} onClick={() => setOpen(wide ? null : i)} style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", minHeight: 50, padding: 0, background: "transparent", border: "none", textAlign: "left" }}>
              <span style={{ width: "0.9rem", fontSize: "0.8rem", color: TEXT_MUTED }}>{i + 1}</span>
              <span style={{ ...cut, fontSize: "0.88rem", color: theme ? TEXT_MAIN : TEXT_MUTED }}>{theme?.name ?? "空き"}</span>
              <span style={{ fontSize: "0.76rem", color: TEXT_MUTED }}>{wide ? "閉じる" : theme ? "変える" : "使う"}</span>
            </button>
            {wide && <Edit key={theme?.id ?? 0} theme={theme} past={pastThemes(data, today).map((t) => ({ theme: t, days: onCount(data, t.id) }))} onFix={(name) => theme && save((s) => fixTheme(s, theme.id, name))} onNew={(name) => save((s) => newTheme(s, i, name, today))} onPut={(id) => save((s) => putTheme(s, i, id, today))} />}
          </div>
        );
      })}
      {error && <p style={{ ...errorTextStyle, margin: "4px 0 10px" }}>{error}</p>}
    </div>
  );
};

export default SwitchSettingsCard;
