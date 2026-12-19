// src/components/JibunSection.tsx — じぶん＝自分の説明書（2026-12-19「仕組み3」）
//
// 今までは「好きなもの・真理図鑑・名言・自己分析」が別々のリストで、書いたら見返すきっかけがなかった。
// ここでは1ページの「説明書」にまとめて読み返せるようにし、半年に1回「見直した」を押す。
// 見直しの日は「これから」（未来の年表）にも出る。毎日の日記は別のアプリなので、ここで毎日何かを聞くことはしない。
// 中身はそれぞれの画面（今までのまま）で直す。このページは読むためのもので、データを書きかえるのは「見直した」の日付だけ。
import React, { useEffect, useMemo, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { useLifeStore } from "../domain/LifeStoreContext";
import { addMonths, REVIEW_MONTHS } from "../domain/future";
import { pointRanking } from "../domain/favorites";
import type { FavoriteItem, StrategyItem, UserProfile } from "../domain/models";
import { setNewIntent, type OpenFn } from "../navigation";
import WriteButton from "./WriteButton";
import { isTruth, isUnfound, pickOfTheDay, truthLead, truthText, todayString } from "./strategy/common";
import {
  outerStyle,
  scrollAreaStyle,
  contentMaxWidth,
  fixedHeaderStyle,
  pageTitleStyle,
  cardStyle,
  cardLabelStyle,
  primaryButtonStyle,
  TEXT_MAIN,
  TEXT_SUB,
  TEXT_MUTED,
  ACCENT,
  LINE,
  LINE_2,
  SECTION_COLORS,
} from "./uiStyles";

const wrap: React.CSSProperties = { overflowWrap: "anywhere", wordBreak: "break-word" };
const linkButton: React.CSSProperties = { background: "transparent", border: "none", color: ACCENT, fontSize: "0.82rem", padding: "8px 0 0", textAlign: "left" };

const VALUES: Array<{ key: keyof UserProfile; label: string }> = [
  { key: "fuel", label: "元気が出ること" },
  { key: "rules", label: "譲れないこと" },
  { key: "deep", label: "本音" },
  { key: "strengths", label: "強み" },
  { key: "weaknesses", label: "弱み" },
];

const daysSince = (date: string, today: string): number =>
  Math.round((new Date(`${today}T00:00:00`).getTime() - new Date(`${date}T00:00:00`).getTime()) / 86400000);

const Block: React.FC<{ label: string; color: string; children: React.ReactNode; more?: { text: string; onClick: () => void }[] }> = ({ label, color, children, more }) => (
  <section style={{ ...cardStyle, borderLeft: `3px solid ${color}` }}>
    <span style={{ ...cardLabelStyle, color }}>{label}</span>
    {children}
    {more && (
      <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
        {more.map((m) => (
          <button key={m.text} type="button" onClick={m.onClick} style={linkButton}>
            {m.text} ›
          </button>
        ))}
      </div>
    )}
  </section>
);

const Chip: React.FC<{ text: string; color: string }> = ({ text, color }) => (
  <span style={{ fontSize: "0.82rem", color: TEXT_MAIN, border: `1px solid ${color}66`, borderRadius: 999, padding: "2px 10px", ...wrap }}>{text}</span>
);

const JibunSection: React.FC<{ onOpen: OpenFn }> = ({ onOpen }) => {
  const { user } = useAuth();
  const store = useLifeStore();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [favorites, setFavorites] = useState<FavoriteItem[]>([]);
  const [strategies, setStrategies] = useState<StrategyItem[]>([]);
  const [reviewedAt, setReviewedAt] = useState<string | undefined>(undefined);
  const [loaded, setLoaded] = useState(false);
  const [savingReview, setSavingReview] = useState(false);
  const today = todayString();

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void Promise.all([store.getUserProfile(user.uid), store.getFavorites(user.uid), store.getStrategies(user.uid), store.getSelfReviewedAt()])
      .then(([p, f, s, r]) => {
        if (cancelled) return;
        setProfile(p);
        setFavorites(f);
        setStrategies(s);
        setReviewedAt(r);
      })
      .catch((e: unknown) => console.error(e))
      .finally(() => !cancelled && setLoaded(true));
    return () => {
      cancelled = true;
    };
  }, [user, store]);

  const truths = useMemo(() => strategies.filter((i) => isTruth(i) && !isUnfound(i)), [strategies]);
  const quotes = useMemo(() => strategies.filter((i) => i.kind === "quote"), [strategies]);
  const todays = useMemo(() => pickOfTheDay([...truths].sort((a, b) => a.id.localeCompare(b.id)), today), [truths, today]);
  const pinned = useMemo(() => truths.filter((t) => t.pinned && t.id !== todays?.id).slice(0, 3), [truths, todays]);
  const quoteOfDay = useMemo(() => pickOfTheDay([...quotes].sort((a, b) => a.id.localeCompare(b.id)), today), [quotes, today]);
  const likes = useMemo(() => favorites.filter((f) => f.feeling === "like").sort((a, b) => b.level - a.level), [favorites]);
  const dislikes = useMemo(() => favorites.filter((f) => f.feeling === "dislike").sort((a, b) => b.level - a.level), [favorites]);
  const likePoints = useMemo(() => pointRanking(favorites, "like").slice(0, 4), [favorites]);
  const values = VALUES.filter((v) => typeof profile?.[v.key] === "string" && String(profile[v.key]).trim());

  const due = !reviewedAt || addMonths(reviewedAt, REVIEW_MONTHS) <= today;

  const markReviewed = async (): Promise<void> => {
    setSavingReview(true);
    try {
      await store.saveSelfReviewedAt(today);
      setReviewedAt(today);
    } catch (e) {
      console.error(e);
      window.alert("保存に失敗しました");
    } finally {
      setSavingReview(false);
    }
  };

  return (
    <div style={outerStyle}>
      <div style={fixedHeaderStyle}>
        <div style={{ width: "100%", maxWidth: contentMaxWidth, display: "flex", alignItems: "baseline", gap: 10 }}>
          <h1 style={pageTitleStyle}>じぶん</h1>
          <span style={{ fontSize: "0.78rem", color: TEXT_MUTED }}>自分の説明書</span>
        </div>
      </div>

      <div style={scrollAreaStyle}>
        <div style={{ width: "100%", maxWidth: contentMaxWidth, paddingBottom: 90, minWidth: 0 }}>
          {!loaded ? (
            <p style={{ textAlign: "center", color: TEXT_MUTED, marginTop: 24 }}>読み込み中…</p>
          ) : (
            <>
              <section style={{ ...cardStyle, borderColor: due ? ACCENT : LINE, display: "flex", flexDirection: "column", gap: 10 }}>
                <span style={{ fontSize: "0.9rem", color: due ? TEXT_MAIN : TEXT_SUB, lineHeight: 1.7 }}>
                  {reviewedAt
                    ? `最後に見直したのは ${reviewedAt.replaceAll("-", "/")}（${daysSince(reviewedAt, today)}日前）。`
                    : "まだ見直したことがない。"}
                  {due ? "読み返して、今の自分とずれているところを直そう。" : `次は ${addMonths(reviewedAt!, REVIEW_MONTHS).replaceAll("-", "/")} ごろ。`}
                </span>
                {due && (
                  <button type="button" onClick={() => void markReviewed()} disabled={savingReview} style={primaryButtonStyle}>
                    {savingReview ? "保存中…" : "読み返した（見直した日にする）"}
                  </button>
                )}
              </section>

              {todays && (
                <Block label="今日の真理" color={SECTION_COLORS.strategy}>
                  <button type="button" onClick={() => onOpen("jibun", "strategy")} style={{ background: "transparent", border: "none", padding: 0, textAlign: "left", color: TEXT_MAIN, width: "100%" }}>
                    {truthLead(todays) && <span style={{ display: "block", fontSize: "0.8rem", color: TEXT_MUTED }}>{truthLead(todays)}</span>}
                    <span style={{ display: "block", fontSize: "1.05rem", fontWeight: 700, lineHeight: 1.7, ...wrap }}>{truthText(todays)}</span>
                  </button>
                </Block>
              )}

              <Block label="大事にしていること" color={SECTION_COLORS.profile} more={[{ text: values.length ? "自己分析で直す" : "自己分析を書く", onClick: () => onOpen("jibun", "profile") }]}>
                {values.length === 0 ? (
                  <p style={{ margin: 0, color: TEXT_MUTED, fontSize: "0.88rem" }}>元気が出ること・譲れないこと・強みなどを書くと、ここにまとまる。</p>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    {values.map((v) => (
                      <div key={v.key}>
                        <span style={{ display: "block", fontSize: "0.74rem", color: TEXT_MUTED, fontWeight: 700 }}>{v.label}</span>
                        <span style={{ display: "block", fontSize: "0.92rem", color: TEXT_MAIN, lineHeight: 1.7, ...wrap }}>{String(profile![v.key])}</span>
                      </div>
                    ))}
                  </div>
                )}
              </Block>

              <Block label="好きなもの・苦手なもの" color={SECTION_COLORS.favorites} more={[{ text: "好きなものをひらく", onClick: () => onOpen("jibun", "favorites") }]}>
                {likes.length === 0 && dislikes.length === 0 ? (
                  <p style={{ margin: 0, color: TEXT_MUTED, fontSize: "0.88rem" }}>好きな漫画・映画・人などを足すと、ここにまとまる。</p>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    {likes.length > 0 && (
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                        {likes.slice(0, 10).map((f) => (
                          <Chip key={f.id} text={f.title} color={SECTION_COLORS.favorites} />
                        ))}
                      </div>
                    )}
                    {likePoints.length > 0 && (
                      <span style={{ fontSize: "0.85rem", color: TEXT_SUB, lineHeight: 1.7 }}>惹かれるのは「{likePoints.map((p) => p.point).join("」「")}」</span>
                    )}
                    {dislikes.length > 0 && (
                      <div>
                        <span style={{ display: "block", fontSize: "0.74rem", color: TEXT_MUTED, fontWeight: 700, marginBottom: 4 }}>苦手</span>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                          {dislikes.slice(0, 6).map((f) => (
                            <Chip key={f.id} text={f.title} color={LINE_2} />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </Block>

              <Block
                label="効く言葉"
                color={SECTION_COLORS.quotes}
                more={[
                  { text: `真理図鑑（${truths.length}）`, onClick: () => onOpen("jibun", "strategy") },
                  { text: `名言（${quotes.length}）`, onClick: () => onOpen("jibun", "quotes") },
                ]}
              >
                {pinned.length === 0 && !quoteOfDay ? (
                  <p style={{ margin: 0, color: TEXT_MUTED, fontSize: "0.88rem" }}>真理図鑑でピン留めした真理と、名言がここに出る。</p>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    {pinned.map((t) => (
                      <span key={t.id} style={{ fontSize: "0.92rem", color: TEXT_MAIN, lineHeight: 1.7, ...wrap }}>
                        ・{truthLead(t) ? `${truthLead(t)}、` : ""}
                        {truthText(t)}
                      </span>
                    ))}
                    {quoteOfDay && (
                      <span style={{ fontSize: "0.92rem", color: TEXT_SUB, lineHeight: 1.7, fontStyle: "italic", ...wrap }}>
                        「{quoteOfDay.title}」{quoteOfDay.source ? `　${quoteOfDay.source}` : ""}
                      </span>
                    )}
                  </div>
                )}
              </Block>
            </>
          )}
        </div>
      </div>

      <WriteButton
        onPick={(c) => {
          setNewIntent(c.intent);
          onOpen(c.view, c.tab);
        }}
      />
    </div>
  );
};

export default JibunSection;
