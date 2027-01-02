// src/components/kiroku/SharePage.tsx — 子どもの成長を、家族と共有する（2026-12-29、本人「こっちが決めた人しか入れないように」）
//
// 足した人だけが、家族用のアプリで 見る・写真を入れる・ひとことを書く ができる。アドレスを送るのは本人（MYME からは何も送らない）。
import React, { useState } from "react";
import { useAuth } from "../../auth/AuthContext";
import { useLifeStore } from "../../domain/LifeStoreContext";
import { NO_SHARE, addPerson, mailProblem, removePerson, sharedWith, type SharePerson } from "../../domain/growthShare";
import { inviteUrl, FAMILY_APP } from "../../family/config";
import { useBackClose } from "../../hooks/useBackClose";
import { driveService } from "../../infrastructure/GoogleDriveService";
import { growthShareQ, videoLooksQ, workSlotsQ } from "../../store/queries";
import { useLive } from "../../store/useLive";
import { useSaving } from "../../store/useSaving";
import { getTodayString, toDateString } from "../../utils/dateUtils";
import { newId } from "../../utils/id";
import FullPage from "../FullPage";
import { NameDot } from "../growth/Words";
import { dayText } from "../growth/growthParts";
import { syncLooks } from "./driveLooks";
import { refillSlots, slotProblem } from "./familySlots";
import { ACCENT, DANGER_COLOR, LINE, OK_COLOR, TEXT_MUTED, TEXT_SUB, backButtonStyle, cardLabelStyle, cardStyle, errorTextStyle, inputStyle, labelStyle, modalContentStyle, modalOverlayStyle, primaryButtonStyle, secondaryButtonStyle, sectionTitleStyle } from "../uiStyles";

const CAN = ["子どもの名前と誕生日・記録・作品を見る", "写真・動画と文で記録を残す（残した人の名前が付く）・ひとことを書く", "自分が残した記録を直す・消す（写真・動画の足し引きも）", "ドライブから付けた動画を、ドライブで見る（動画の名前と、持ち主の名前・メールアドレスも見える。スマホに保存もできる）"];
const CANNOT = ["ほかの人が残した記録を直す・消す", "私の年表・日記・資産・からだ・ToDo・手紙など、成長のほかを見る", "ドライブの、その動画のほかのファイルを見る"];

const seenText = (at: number | undefined): string => {
  if (!at) return "まだ開いていない";
  const day = toDateString(new Date(at));
  return `最後に開いた：${day === getTodayString() ? "今日" : dayText(day)}`;
};

/** ドライブの許可は、押したその時に取っておく（保存を待ってからだと、許可の画面が出せない） */
const linkDrive = async (): Promise<void> => {
  if (!driveService.isSignedIn) await driveService.userAction(() => driveService.accessToken()).catch((e: unknown) => console.error(e));
};

const SharePage: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const store = useLifeStore();
  const { user } = useAuth();
  const share = useLive(growthShareQ);
  const slots = useLive(workSlotsQ).data;
  const looks = useLive(videoLooksQ).data;
  const { saving, error, run } = useSaving();
  const s = share.data ?? { ...NO_SHARE, seen: {} as Record<string, number> };
  const people = sharedWith(s);
  /** 写真の置き場所ができているか。まだ読めていない間は、できていることにして何も出さない */
  const ready = share.loading || slots === undefined || (!!s.folderId && slots >= 2);
  /** もう共有していない人に、動画を見る許しが残っている本数（外した時に、ドライブにつながっていなかった） */
  const left = share.loading ? 0 : [...(looks?.values() ?? [])].filter((l) => Object.keys(l.people).some((id) => !people.some((p) => p.id === id))).length;
  /** 見る許しを付けられなかった動画の数 */
  const [missed, setMissed] = useState(0);
  const [closing, setClosing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<SharePerson | null>(null);
  const [me, setMe] = useState<string | null>(null);
  const [step, setStep] = useState<{ done: number; all: number } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [made, setMade] = useState(false);
  const [copied, setCopied] = useState(false);
  useBackClose(adding, () => setAdding(false));
  useBackClose(removing !== null, () => setRemoving(null));

  /** 写真の置き場所をドライブに用意する。押した操作の中で呼ぶ（ドライブの許可の画面が出ることがある） */
  const prepare = async (): Promise<void> => {
    setFailed(null);
    setMade(false);
    setStep({ done: 0, all: 0 });
    try {
      await driveService.userAction(async () => {
        if (!driveService.isSignedIn) await driveService.accessToken();
        await refillSlots(store, (done, all) => setStep({ done, all }));
        setMissed(await syncLooks(store, true));
      });
      setMade(true);
    } catch (e) {
      console.error(e);
      setFailed(slotProblem(e));
    } finally {
      setStep(null);
    }
  };
  const add = async (name: string, email: string): Promise<void> => {
    const link = linkDrive();
    if (!(await run(() => store.changeGrowthShare((cur) => addPerson(cur, { id: newId(), name, email, now: Date.now() }))))) return;
    setAdding(false);
    await link;
    await prepare();
  };
  /** 共有から外す。ドライブの動画に付けた見る許しも、その場で外す */
  const remove = async (id: string): Promise<void> => {
    const link = looks && [...looks.values()].some((l) => l.people[id]) ? linkDrive() : Promise.resolve();
    if (!(await run(() => store.changeGrowthShare((cur) => removePerson(cur, id, Date.now()))))) return;
    setRemoving(null);
    setClosing(true);
    await link;
    await syncLooks(store).catch((e: unknown) => console.warn(e));
    setClosing(false);
  };
  const closeLeft = async (): Promise<void> => {
    setClosing(true);
    await linkDrive();
    await syncLooks(store).catch((e: unknown) => console.warn(e));
    setClosing(false);
  };
  const url = inviteUrl();
  const send = async (): Promise<void> => {
    if (!url) return;
    try {
      if (navigator.share) await navigator.share({ title: FAMILY_APP.name, url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
      }
    } catch {
      /* やめただけ */
    }
  };

  return (
    <FullPage
      label="成長を家族と共有"
      header={
        <>
          <button type="button" aria-label="戻る" onClick={onClose} style={{ ...backButtonStyle, fontSize: "1.4rem", lineHeight: 1 }}>
            ‹
          </button>
          <h1 style={{ flex: 1, margin: 0, fontSize: "1.05rem", fontWeight: 600 }}>成長を家族と共有</h1>
        </>
      }
    >
      {error && <p style={{ ...errorTextStyle, margin: "0 0 10px" }}>{error}</p>}
      {(step || failed || !ready || made) && (
        <section style={cardStyle}>
          <span style={cardLabelStyle}>写真の用意</span>
          {step ? (
            <p role="status" style={note}>ドライブに用意している{step.all > 0 ? ` ${step.done}/${step.all}` : "…"}　この画面のまま、少し待ってね</p>
          ) : made && ready ? (
            <p role="status" style={{ ...note, color: OK_COLOR }}>✓ 用意できた。これで {FAMILY_APP.name} に写真が出るよ</p>
          ) : (
            <>
              <p style={note}>{failed ?? `先にこれをしないと、${FAMILY_APP.name} に写真が出ないし、家族が写真を入れられないよ。1回押すだけ。`}</p>
              <button type="button" onClick={() => void prepare()} style={{ ...primaryButtonStyle, borderRadius: 999 }}>
                {failed ? "もう一度用意する" : "用意する"}
              </button>
            </>
          )}
        </section>
      )}
      {left > 0 && !closing && (
        <section role="alert" style={cardStyle}>
          <span style={cardLabelStyle}>動画の許可</span>
          <p style={note}>外した人が、ドライブの動画をまだ{left}本見られるよ。ドライブにつなぐと外せる。</p>
          <button type="button" onClick={() => void closeLeft()} style={{ ...primaryButtonStyle, borderRadius: 999 }}>
            つないで外す
          </button>
        </section>
      )}
      {missed > 0 && <p role="status" style={{ ...note, margin: "0 4px 12px" }}>ドライブの動画{missed}本は、家族に見る許可を付けられなかった。持ち主がほかの人の動画か、Google のアドレスではない人がいるかもしれない。</p>}
      <section style={cardStyle}>
        <span style={cardLabelStyle}>共有している人</span>
        {share.loading ? (
          <p style={{ color: TEXT_MUTED, fontSize: "0.86rem" }}>読み込み中…</p>
        ) : people.length === 0 ? (
          <p style={{ margin: "6px 0 16px", fontSize: "0.88rem", lineHeight: 1.8, color: TEXT_SUB }}>まだだれとも共有していないよ。足した人だけが、家族用のアプリで見られる。</p>
        ) : (
          people.map((p, i) => (
            <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "13px 0", borderTop: i > 0 ? `1px solid ${LINE}` : "none", overflowWrap: "anywhere" }}>
              <NameDot name={p.name} />
              <span style={{ flex: 1, minWidth: 0, fontSize: "0.78rem", lineHeight: 1.6, color: TEXT_MUTED }}>
                <span style={{ display: "block", fontSize: "0.96rem", fontWeight: 600, color: "#efe9dd" }}>{p.name}</span>
                <span style={{ display: "block" }}>{p.email}</span>
                <span style={{ display: "block", color: s.seen[p.id] ? undefined : ACCENT }}>{seenText(s.seen[p.id])}</span>
              </span>
              <button type="button" aria-label={`${p.name}を外す`} onClick={() => setRemoving(p)} style={{ ...secondaryButtonStyle, padding: "7px 15px", fontSize: "0.84rem", flexShrink: 0 }}>
                外す
              </button>
            </div>
          ))
        )}
        {!share.loading && (
          <button type="button" onClick={() => setAdding(true)} style={{ ...(ready ? primaryButtonStyle : { ...secondaryButtonStyle, width: "100%" }), borderRadius: 999, marginTop: 6 }}>
            家族を足す
          </button>
        )}
      </section>

      {people.length > 0 && (
        <section style={cardStyle}>
          <label style={labelStyle}>
            家族のアプリに出る、私の呼び名
            <input
              value={me ?? s.me}
              placeholder="パパ、ママ、名前など"
              maxLength={20}
              onChange={(e) => setMe(e.target.value)}
              onBlur={() => {
                if (me !== null && me.trim() !== s.me) void run(() => store.changeGrowthShare((cur) => ({ ...cur, me: me.trim() })));
                setMe(null);
              }}
              style={{ ...inputStyle, marginTop: 6, fontWeight: 400 }}
            />
          </label>
          {url && (
            <button type="button" onClick={() => void send()} style={{ ...secondaryButtonStyle, width: "100%", marginTop: 14 }}>
              {copied ? "アドレスを写した。LINE などに貼って送ってね" : "アプリのアドレスを送る"}
            </button>
          )}
        </section>
      )}

      <section style={cardStyle}>
        <span style={cardLabelStyle}>この人たちができること</span>
        <Marks list={CAN} mark="✓" color={OK_COLOR} />
        <span style={{ ...cardLabelStyle, marginTop: 14 }}>できないこと</span>
        <Marks list={CANNOT} mark="–" color={TEXT_MUTED} />
      </section>
      {FAMILY_APP.url && ready && (
        <>
          <a href={FAMILY_APP.url} target="_blank" rel="noopener" style={{ display: "block", textAlign: "center", padding: 12, fontSize: "0.88rem", color: ACCENT, textDecoration: "none" }}>
            家族のアプリの見え方を見る ›
          </a>
          {!step && !made && !failed && (
            <button type="button" onClick={() => void prepare()} style={{ ...quiet, paddingTop: 6, fontSize: "0.8rem", color: TEXT_MUTED }}>
              写真が出ない時は、用意をやり直す
            </button>
          )}
        </>
      )}

      {adding && <AddSheet saving={saving} problem={(mail) => mailProblem(s, mail, user?.email ?? null)} onSave={(n, m) => void add(n, m)} onClose={() => setAdding(false)} />}
      {removing && (
        <div style={modalOverlayStyle} onClick={() => setRemoving(null)}>
          <div role="dialog" aria-label={`${removing.name}を外す`} style={modalContentStyle} onClick={(e) => e.stopPropagation()}>
            <h3 style={sectionTitleStyle}>{removing.name}を外す？</h3>
            <p style={{ margin: "0 0 18px", fontSize: "0.88rem", lineHeight: 1.8, color: TEXT_SUB }}>外したら、もう新しく読めなくなって、書けなくもなるよ。ドライブの動画を見る許可も外す。{removing.name}が入れた作品と、書いた記録は、そのまま残る。</p>
            <button
              type="button"
              disabled={saving}
              onClick={() => void remove(removing.id)}
              style={{ ...primaryButtonStyle, background: "rgba(229,120,109,0.16)", color: DANGER_COLOR }}
            >
              {saving ? "外している…" : "外す"}
            </button>
            <button type="button" onClick={() => setRemoving(null)} style={quiet}>
              やめる
            </button>
          </div>
        </div>
      )}
    </FullPage>
  );
};

const note: React.CSSProperties = { margin: "0 0 14px", fontSize: "0.82rem", lineHeight: 1.7, color: TEXT_SUB };
const quiet: React.CSSProperties = { width: "100%", background: "none", border: "none", padding: "14px 0 2px", color: TEXT_SUB, fontSize: "0.9rem" };

const Marks: React.FC<{ list: string[]; mark: string; color: string }> = ({ list, mark, color }) => (
  <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
    {list.map((t) => (
      <li key={t} style={{ display: "flex", gap: 12, padding: "4px 0", fontSize: "0.88rem", lineHeight: 1.6 }}>
        <span aria-hidden="true" style={{ color, width: "0.9rem", flexShrink: 0 }}>{mark}</span>
        {t}
      </li>
    ))}
  </ul>
);

const AddSheet: React.FC<{ saving: boolean; problem: (email: string) => string | null; onSave: (name: string, email: string) => void; onClose: () => void }> = ({ saving, problem, onSave, onClose }) => {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const save = (): void => {
    const e = !name.trim() ? "呼び名を入れてね" : problem(email);
    setError(e);
    if (!e) onSave(name, email);
  };
  return (
    <div style={modalOverlayStyle} onClick={onClose}>
      <div role="dialog" aria-label="家族を足す" style={modalContentStyle} onClick={(e) => e.stopPropagation()}>
        <h3 style={sectionTitleStyle}>家族を足す</h3>
        <label style={labelStyle}>
          呼び名
          <input value={name} maxLength={20} placeholder="おばあちゃん" onChange={(e) => { setName(e.target.value); setError(null); }} style={{ ...inputStyle, marginTop: 6, fontWeight: 400 }} />
        </label>
        <label style={{ ...labelStyle, marginTop: 14 }}>
          Google のメールアドレス
          <input value={email} type="email" inputMode="email" autoCapitalize="off" autoCorrect="off" autoComplete="off" placeholder="family@example.com" onChange={(e) => { setEmail(e.target.value); setError(null); }} style={{ ...inputStyle, marginTop: 6, fontWeight: 400 }} />
        </label>
        {error && <p style={errorTextStyle}>{error}</p>}
        <p style={{ margin: "14px 0 16px", fontSize: "0.82rem", lineHeight: 1.8, color: TEXT_MUTED }}>このアドレスの Google でログインした人だけが開けるよ。足したあと、家族用アプリのアドレスを自分で送ってね。</p>
        <button type="button" disabled={saving} onClick={save} style={primaryButtonStyle}>
          {saving ? "足している…" : "足す"}
        </button>
        <button type="button" onClick={onClose} style={quiet}>
          やめる
        </button>
      </div>
    </div>
  );
};

export default SharePage;
