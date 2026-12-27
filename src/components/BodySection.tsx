// src/components/BodySection.tsx — からだ（スマートバンドの日々の記録）
//
// データは Firestore（users/{uid}/health）にあり、中継アプリ（android/）が毎日送ってくる。
// ここでは読んで見せるだけ。端末内の DB には入れない。
// その日の調子（3段階）は自分で付ける記録で、users/{uid}/bodyRatings に保存する（中継アプリの上書きに巻き込まれない）。
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import type { BodyDay, RoomSummary } from "../domain/body";
import { shiftDate, withDays, withEmptyDaysUpTo, formatDayLabel, parseRoomSamples, parseSwitchBotCsv, summarizeRoom } from "../domain/body";
import type { PhoneMap } from "../domain/phone";
import { DEFAULT_SLEEP_GOAL, SLEEP_SCORE_BACK_DAYS, sleepScores } from "../domain/sleepScore";
import type { RatingMap, RoomDocs } from "../infrastructure/bodyRemote";
import {
  cacheRating,
  fetchBodyDays,
  fetchPhoneDays,
  fetchRatings,
  fetchRoomDocs,
  importRoomSamples,
  loadCachedBodyDays,
  loadCachedPhoneDays,
  loadCachedRoomDocs,
  loadCachedRatings,
  makePairingCode,
  saveRating,
} from "../infrastructure/bodyRemote";
import { STEPS_TARGET, TabBar, NavButton } from "./body/charts";
import { DayView, RatingCard } from "./body/DayView";
import { toDateStr, WeekBars } from "./body/WeekBars";
import { type Ctx, type Period, type Item, type MetricKey, VIEW_PERIODS, ITEM_TABS, metricOf } from "./body/metrics";
import { MetricDetail, SleepPage, ActivityPage } from "./body/MetricPages";
import AnalysisPage from "./body/AnalysisPage";
import MonthLines from "./body/MonthLines";
import YearLines from "./body/YearLines";
import { useSlideIn, useSwipeDays } from "../hooks/useSwipeDays";
import { sleepGoalQ } from "../store/queries";
import { useLiveOr } from "../store/useLive";
import { takeBodyStart } from "../navigation";
import SectionHeader from "./SectionHeader";
import {
  outerStyle,
  scrollAreaStyle,
  contentMaxWidth,
  cardStyle,
  textareaStyle,
  secondaryButtonStyle,
  errorTextStyle,
  emptyStateStyle,
  LINE_2,
  TEXT_MUTED,
  TEXT_SUB,
  WARN_COLOR,
  SECTION_COLORS,
} from "./uiStyles";

type Props = { onBack: () => void };

const BodySection: React.FC<Props> = ({ onBack }) => {
  const { user } = useAuth();
  const [loadedDays, setDays] = useState<BodyDay[]>(() => loadCachedBodyDays());
  // 今日の記録がまだ届いていなくても、今日（までの空の日）を並べる。そうしないと今日の調子を付けられない
  // 今日の日付は毎回見る（アプリを開いたまま日付がまたがれても、新しい今日が足される）
  const todayStr = toDateStr(new Date());
  const [ratings, setRatings] = useState<RatingMap>(() => loadCachedRatings());
  const [roomDocs, setRoomDocs] = useState<RoomDocs>(() => loadCachedRoomDocs());
  const [phone, setPhone] = useState<PhoneMap>(() => loadCachedPhoneDays());
  const [phoneFailed, setPhoneFailed] = useState(false);
  const loadedAt = useRef(0);
  // ホームの睡眠の点・歩数・使用時間から来たときは、そのページの、その日から始める
  const [fromHome] = useState(takeBodyStart);
  const [selected, setSelected] = useState<string | null>(fromHome?.date ?? null);
  const [slide, setSlide] = useState<0 | 1 | -1>(0);
  const [period, setPeriod] = useState<Period>("day");
  /** 「年」から開いた月の日付。タブで「月」を押したときは、開いている日の月 */
  const [monthOf, setMonthOf] = useState<string | null>(null);
  const [item, setItem] = useState<Item>(!fromHome ? "all" : fromHome.what === "sleep" ? "sleep" : "activity");
  /** 活動のページで最初に開く項目（「すべて」のスマホの欄を押したときはスマホ） */
  const [metric, setMetric] = useState<MetricKey | undefined>(fromHome && fromHome.what !== "sleep" ? fromHome.what : undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [range, setRange] = useState(90);
  // 睡眠の点の「いつも」を出すために、見せる日数より前の分も読んである（loadedDays）。並べるのは range の分だけ
  const days = useMemo(() => {
    const from = shiftDate(todayStr, -range);
    const extra = [...Object.keys(phone), ...(fromHome ? [fromHome.date] : [])].filter((d) => d >= from && d <= todayStr);
    return withDays(withEmptyDaysUpTo(loadedDays.filter((d) => d.date >= from), todayStr), extra);
  }, [loadedDays, todayStr, range, phone, fromHome]);
  const goal = useLiveOr(sleepGoalQ, DEFAULT_SLEEP_GOAL);
  const scores = useMemo(() => sleepScores(loadedDays, goal), [loadedDays, goal]);
  const [code, setCode] = useState<string | null>(null);
  const [codeMessage, setCodeMessage] = useState<string | null>(null);
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    loadedAt.current = Date.now();
    setLoading(true);
    setError(null);
    try {
      const [loaded, loadedRatings, loadedRoom, loadedPhone] = await Promise.all([
        fetchBodyDays(user.uid, range + SLEEP_SCORE_BACK_DAYS),
        fetchRatings(user.uid).catch(() => null),
        fetchRoomDocs(user.uid, range).catch(() => null),
        fetchPhoneDays(user.uid, range).catch((e: unknown) => {
          console.error(e);
          return null;
        }),
      ]);
      setDays(loaded);
      if (loadedRatings) setRatings(loadedRatings);
      if (loadedRoom) setRoomDocs(loadedRoom);
      if (loadedPhone) setPhone(loadedPhone);
      setPhoneFailed(loadedPhone === null);
    } catch (e) {
      console.error(e);
      const errCode = e instanceof Error ? ((e as { code?: string }).code ?? e.message) : String(e);
      setError(
        `${loadedDays.length > 0 ? "最新を読み込めなかったので、前回の分を出しています。" : "読み込めませんでした。電波の良いところでもう一度。"}（${errCode}）`,
      );
    } finally {
      setLoading(false);
    }
    // days は表示メッセージの分岐にだけ使う。依存に入れると読み込みが繰り返される。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, range]);

  useEffect(() => {
    void load();
  }, [load]);

  // 中継アプリで送ってから戻ってきたときに、開き直さなくても届いた分が出るように
  useEffect(() => {
    const again = (): void => {
      if (document.visibilityState === "visible" && Date.now() - loadedAt.current > 10_000) void load();
    };
    document.addEventListener("visibilitychange", again);
    return () => document.removeEventListener("visibilitychange", again);
  }, [load]);

  // 睡眠の時間帯（寝た〜起きた）の部屋の平均。部屋の記録が無い晩は入らない
  const samples = useMemo(() => Object.values(roomDocs).flatMap((raw) => parseRoomSamples(raw)).sort((a, b) => a.ms - b.ms), [roomDocs]);
  const room = useMemo(() => {
    const out: Record<string, RoomSummary> = {};
    for (const d of days) {
      if (d.sleepStartMs === null || d.sleepEndMs === null) continue;
      const r = summarizeRoom(samples, d.sleepStartMs, d.sleepEndMs);
      if (r) out[d.date] = r;
    }
    return out;
  }, [samples, days]);
  const ctx: Ctx = useMemo(() => ({ ratings, room, samples, scores, phone }), [ratings, room, samples, scores, phone]);

  const index = Math.max(0, days.findIndex((d) => d.date === selected)); // 未選択・見つからないときは最新日
  const day: BodyDay | undefined = days[index];

  /** 前の日・次の日へ。‹ › と、横に払うのと同じ（days は新しい順） */
  const move = (n: 1 | -1): void => {
    const next = days[index - n];
    if (!next) return;
    setSlide(n);
    setSelected(next.date);
  };
  const swipe = useSwipeDays(move);
  const sliding = useSlideIn(day?.date, slide);

  const changeRating = (value: number | null): void => {
    if (!user || !day) return;
    const date = day.date;
    const before = ratings;
    setRatings(cacheRating(ratings, date, value)); // 先に画面へ出し、保存に失敗したら戻す
    saveRating(user.uid, date, value).catch((e) => {
      console.error(e);
      setRatings(cacheRating(before, date, before[date] ?? null));
      setError("調子を保存できませんでした。電波の良いところでもう一度。");
    });
  };

  const openItem = (i: Item, m?: MetricKey): void => {
    setItem(i);
    setMetric(m);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  /** 週・月から、その日の「日」画面（すべて）へ */
  const openDay = (date: string): void => {
    setSlide(0);
    setSelected(date);
    setPeriod("day");
    setItem("all");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  /** 年から、その日の月へ */
  const openMonth = (date: string): void => {
    setMonthOf(date);
    setPeriod("month");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  /** 「週」「月」「年」で昔の分を開いたとき、その月の1日まで読み込み範囲を広げる */
  const needFrom = (date: string): void => {
    const [y, m, d] = date.split("-").map(Number);
    const diff = Math.ceil((Date.now() - new Date(y, m - 1, d).getTime()) / 86400000) + 1;
    setRange((r) => Math.max(r, diff));
  };

  const pick = (date: string): void => {
    setSlide(0);
    setSelected(date);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const importCsv = async (file: File | undefined): Promise<void> => {
    if (!user || !file) return;
    setImporting(true);
    setImportMessage("読み込み中…");
    try {
      const samples = parseSwitchBotCsv(await file.text());
      if (samples.length === 0) {
        setImportMessage("温度と湿度の列が見つかりませんでした。SwitchBot の履歴の書き出しファイルか確認してください。");
        return;
      }
      const dayCount = await importRoomSamples(user.uid, samples);
      setImportMessage(`${samples.length}件（${dayCount}日分）を取り込みました。`);
      await load();
    } catch (e) {
      console.error(e);
      setImportMessage(`取り込めませんでした（${e instanceof Error ? ((e as { code?: string }).code ?? e.message) : String(e)}）`);
    } finally {
      setImporting(false);
    }
  };

  const showCode = async (): Promise<void> => {
    if (!user) return;
    try {
      setCodeMessage(null);
      setCode(await makePairingCode(user.uid));
    } catch (e) {
      console.error(e);
      setCodeMessage(e instanceof Error ? e.message : "連携コードを作れませんでした");
    }
  };

  const copyCode = async (): Promise<void> => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCodeMessage("コピーしました。中継アプリに貼ってください。");
    } catch {
      setCodeMessage("コピーできませんでした。枠を長押しして全選択→コピーしてください。");
    }
  };

  return (
    <div style={outerStyle}>
      <SectionHeader title="からだ" onBack={onBack} accentColor={SECTION_COLORS.body} />

      <div style={scrollAreaStyle}>
        <div style={{ width: "100%", maxWidth: contentMaxWidth, paddingBottom: 48, display: "flex", flexDirection: "column", gap: 10 }}>
          {error && <p style={errorTextStyle}>{error}</p>}

          {!day ? (
            <p style={emptyStateStyle}>
              {loading ? "読み込み中…" : "まだバンドの記録が届いていません。下の「バンド連携」で中継アプリとつなぐと、毎日ここに入ります。"}
            </p>
          ) : (
            <>
              <TabBar equal tabs={VIEW_PERIODS} value={period} onChange={(p) => { setMonthOf(null); setPeriod(p); }} />

              {period === "month" ? (
                <MonthLines days={days} ratings={ratings} phone={phone} phoneFailed={phoneFailed} selected={monthOf ?? day.date} loading={loading} onOpenDay={openDay} onNeedFrom={needFrom} />
              ) : period === "year" ? (
                <YearLines today={todayStr} days={days} scores={scores} ratings={ratings} phone={phone} phoneFailed={phoneFailed} loading={loading} onOpenMonth={openMonth} onNeedFrom={needFrom} />
              ) : period === "analysis" ? (
                <AnalysisPage days={days} ratings={ratings} phone={phone} goal={goal} stepsTarget={STEPS_TARGET} />
              ) : period === "week" ? (
                <WeekBars days={days} ratings={ratings} selected={day.date} loading={loading} onPick={openDay} onNeedFrom={needFrom} />
              ) : (
                <div {...swipe} style={{ display: "flex", flexDirection: "column", gap: 10, minWidth: 0, touchAction: "pan-y" }}>
                  <div style={{ display: "grid", gridTemplateColumns: "44px minmax(0, 1fr) 44px", alignItems: "center" }}>
                    <NavButton label="‹" disabled={index >= days.length - 1} onClick={() => move(-1)} />
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10 }}>
                      <span style={{ fontSize: "1.25rem", fontWeight: 600 }}>{formatDayLabel(day.date)}</span>
                      {index > 0 && (
                        <button type="button" onClick={() => { setSlide(1); setSelected(null); }} style={{ background: "transparent", border: `1px solid ${LINE_2}`, borderRadius: 99, padding: "5px 12px", fontSize: "0.76rem", color: TEXT_SUB, whiteSpace: "nowrap" }}>
                          {days[0].date === todayStr ? "今日へ" : "最新へ"}
                        </button>
                      )}
                    </div>
                    <NavButton label="›" disabled={index <= 0} onClick={() => move(1)} />
                  </div>

                  <TabBar tabs={ITEM_TABS} value={item} onChange={(i) => { setItem(i); setMetric(undefined); }} />

                  <div ref={sliding} style={{ display: "flex", flexDirection: "column", gap: 10, minWidth: 0 }}>
                  {item === "all" ? (
                    <>
                      <RatingCard rating={ratings[day.date] ?? null} onChange={changeRating} />
                      <DayView day={day} room={room[day.date]} score={scores[day.date]} phone={phone[day.date]} hasPhone={Object.keys(phone).length > 0} phoneFailed={phoneFailed} onOpen={openItem} />
                    </>
                  ) : item === "sleep" ? (
                    <SleepPage days={days} ctx={ctx} day={day} onPick={pick} />
                  ) : item === "activity" ? (
                    <ActivityPage days={days} ctx={ctx} day={day} onPick={pick} first={metric} />
                  ) : (
                    <>
                      <RatingCard rating={ratings[day.date] ?? null} onChange={changeRating} />
                      <MetricDetail metric={metricOf("rating")} days={days} ctx={ctx} day={day} onPick={pick} />
                    </>
                  )}
                  </div>
                </div>
              )}

              <button type="button" disabled={loading} onClick={() => setRange((r) => r + 180)} style={{ ...secondaryButtonStyle, width: "100%" }}>
                {loading ? "読み込み中…" : "さらに前を見る"}
              </button>
            </>
          )}

          <section style={{ marginTop: 20 }}>
            <div style={{ fontSize: "0.75rem", color: TEXT_MUTED, fontWeight: 600, margin: "0 4px 8px" }}>バンド連携</div>
            <div style={{ ...cardStyle, marginBottom: 0 }}>
              <p style={{ margin: 0, fontSize: "0.85rem", color: TEXT_SUB, lineHeight: 1.7 }}>
                中継アプリに貼る連携コードを出します。最初の1回だけでOK。
              </p>
              {code === null ? (
                <button type="button" onClick={() => void showCode()} style={{ ...secondaryButtonStyle, marginTop: 12, width: "100%" }}>
                  連携コードを出す
                </button>
              ) : (
                <>
                  <p style={{ margin: "12px 0 8px", fontSize: "0.78rem", color: WARN_COLOR, lineHeight: 1.6 }}>
                    このコードは自分のアカウントの鍵です。人に見せないでください。
                  </p>
                  <textarea readOnly value={code} rows={4} onFocus={(e) => e.currentTarget.select()} style={{ ...textareaStyle, fontSize: "0.7rem", wordBreak: "break-all" }} />
                  <button type="button" onClick={() => void copyCode()} style={{ ...secondaryButtonStyle, marginTop: 10, width: "100%" }}>
                    コピーする
                  </button>
                </>
              )}
              {codeMessage && <p style={{ margin: "10px 0 0", fontSize: "0.8rem", color: TEXT_MUTED }}>{codeMessage}</p>}
            </div>
            <div style={{ ...cardStyle, marginBottom: 0, marginTop: 10 }}>
              <p style={{ margin: 0, fontSize: "0.85rem", color: TEXT_SUB, lineHeight: 1.7 }}>
                SwitchBot の履歴（CSV）から、過去の部屋の温湿度を取り込みます。同じ時刻の分は重ならないので、何度入れても大丈夫。
              </p>
              <label style={{ ...secondaryButtonStyle, display: "block", textAlign: "center", boxSizing: "border-box", marginTop: 12, width: "100%", opacity: importing ? 0.6 : 1 }}>
                {importing ? "取り込み中…" : "CSV を選んで取り込む"}
                <input
                  type="file"
                  accept=".csv,text/csv,text/plain"
                  disabled={importing}
                  style={{ display: "none" }}
                  onChange={(e) => {
                    const f = e.currentTarget.files?.[0];
                    e.currentTarget.value = "";
                    void importCsv(f);
                  }}
                />
              </label>
              {importMessage && <p style={{ margin: "10px 0 0", fontSize: "0.8rem", color: TEXT_MUTED }}>{importMessage}</p>}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

export default BodySection;
