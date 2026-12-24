// src/components/CloudMigration.tsx — 記録をクラウド（Firestore）に移す（下から出るシート）
//
// 手順：① 今の記録をファイルに書き出す（＋ドライブ連携中ならドライブにも） ② クラウドに写す
//       ③ サーバーの件数とくらべる ④ 全部そろっていたら、自分で「切り替える」を押す
// 端末内の記録は消さない。切り替えたあとも「端末の記録に戻す」で戻れる。
import React, { useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { useDriveSync } from "../hooks/useDriveSync";
import { cloudHasData, copyToCloud, readLocalData, type CountRow } from "../infrastructure/migrateToCloud";
import { setStorageMode } from "../infrastructure/storageMode";
import { downloadJson } from "../utils/download";
import { toFileTimestamp } from "../utils/dateUtils";
import {
  modalOverlayStyle,
  modalContentStyle,
  sectionTitleStyle,
  primaryButtonStyle,
  secondaryButtonStyle,
  errorTextStyle,
  LINE,
  TEXT_MAIN,
  TEXT_SUB,
  TEXT_MUTED,
  OK_COLOR,
  DANGER_COLOR,
} from "./uiStyles";

type Props = { onClose: () => void };

type Phase =
  | { kind: "idle" }
  | { kind: "running"; step: string }
  | { kind: "checked"; rows: CountRow[]; ok: boolean; savedTo: string }
  | { kind: "error"; message: string };

const errorText = (e: unknown): string => {
  const code = String((e as { code?: unknown })?.code ?? "");
  if (code.includes("permission-denied")) return "このアカウントではクラウドに書き込めませんでした（持ち主のアカウントだけ使えるようにしてある）。";
  if (code.includes("unavailable") || !navigator.onLine) return "電波が届かなくて写せなかった。電波のいい場所でもう一度やってみて。";
  return e instanceof Error ? e.message : "うまくいかなかった";
};

const CloudMigration: React.FC<Props> = ({ onClose }) => {
  const { user } = useAuth();
  const drive = useDriveSync();
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });

  const run = async (): Promise<void> => {
    if (!user) return;
    if (!navigator.onLine) {
      setPhase({ kind: "error", message: "今は電波が無いみたい。つながっているときにやってね。" });
      return;
    }
    try {
      setPhase({ kind: "running", step: "今の記録を読んでいます…" });
      const data = await readLocalData(user.uid);

      // ① 書き出し（スマホに保存）。ドライブ連携中ならドライブにも
      setPhase({ kind: "running", step: "ファイルに書き出しています…" });
      downloadJson(`MYME_BeforeCloud_${toFileTimestamp()}.json`, data);
      let savedTo = "スマホのダウンロード";
      if (drive.signedIn) {
        const ok = await drive.backupNow({ label: "BeforeCloud", silent: true });
        if (ok) savedTo += "とGoogleドライブ";
      }

      setPhase({ kind: "running", step: "クラウドの様子を見ています…" });
      if (await cloudHasData(user.uid)) {
        const again = window.confirm("クラウドにはもう記録が入ってる（前に写したもの）。\nこの端末の記録で上書きしていい？");
        if (!again) {
          setPhase({ kind: "idle" });
          return;
        }
      }

      // ② 写す ③ くらべる
      setPhase({ kind: "running", step: "クラウドに写しています…（少しかかる）" });
      const result = await copyToCloud(user.uid, data);
      setPhase({ kind: "checked", rows: result.rows, ok: result.ok, savedTo });
    } catch (e) {
      console.error("クラウドへの移しかえに失敗しました", e);
      setPhase({ kind: "error", message: errorText(e) });
    }
  };

  const switchToCloud = (): void => {
    setStorageMode("cloud");
    window.location.reload();
  };

  const busy = phase.kind === "running";

  return (
    <div style={modalOverlayStyle} onClick={busy ? undefined : onClose}>
      <div style={modalContentStyle} onClick={(e) => e.stopPropagation()}>
        <h3 style={sectionTitleStyle}>記録をクラウドに移す</h3>

        {phase.kind === "idle" && (
          <>
            <p style={{ color: TEXT_SUB, fontSize: "0.88rem", lineHeight: 1.8, marginTop: 0 }}>
              今は記録がこのスマホの中だけにある。クラウド（Firestore）に移すと、保存が自動になって、機種変更してもそのまま使える。
            </p>
            <ol style={{ color: TEXT_SUB, fontSize: "0.84rem", lineHeight: 1.9, paddingLeft: "1.3em", margin: "0 0 16px" }}>
              <li>先に今の記録をファイルに書き出す（ドライブ連携中ならドライブにも）</li>
              <li>クラウドに写す</li>
              <li>件数がそろっているか、くらべて見せる</li>
              <li>そろっていたら「切り替える」を押す</li>
            </ol>
            <p style={{ color: TEXT_MUTED, fontSize: "0.78rem", lineHeight: 1.7, margin: "0 0 16px" }}>
              スマホの中の記録は消さずに残す。あとから「自分」画面で端末の記録に戻すこともできる。
            </p>
            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" onClick={() => void run()} style={{ ...primaryButtonStyle, flex: 2 }}>
                はじめる
              </button>
              <button type="button" onClick={onClose} style={{ ...secondaryButtonStyle, flex: 1 }}>
                閉じる
              </button>
            </div>
          </>
        )}

        {phase.kind === "running" && <p style={{ color: TEXT_SUB, fontSize: "0.9rem", textAlign: "center", padding: "24px 0" }}>{phase.step}</p>}

        {phase.kind === "error" && (
          <>
            <p style={errorTextStyle}>{phase.message}</p>
            <p style={{ color: TEXT_MUTED, fontSize: "0.78rem", lineHeight: 1.7 }}>記録はスマホの中にそのまま残ってる。今まで通り使えるよ。</p>
            <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
              <button type="button" onClick={() => void run()} style={{ ...primaryButtonStyle, flex: 2 }}>
                もう一度
              </button>
              <button type="button" onClick={onClose} style={{ ...secondaryButtonStyle, flex: 1 }}>
                閉じる
              </button>
            </div>
          </>
        )}

        {phase.kind === "checked" && (
          <>
            <p style={{ color: TEXT_MUTED, fontSize: "0.78rem", margin: "0 0 10px" }}>書き出し先：{phase.savedTo}</p>
            <div style={{ borderTop: `1px solid ${LINE}`, marginBottom: 14 }}>
              <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 4.5em 4.5em", gap: 6, padding: "6px 0", fontSize: "0.72rem", color: TEXT_MUTED }}>
                <span>項目</span>
                <span style={{ textAlign: "right" }}>スマホ</span>
                <span style={{ textAlign: "right" }}>クラウド</span>
              </div>
              {phase.rows.map((r) => {
                const same = r.local === r.cloud;
                return (
                  <div
                    key={r.label}
                    style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 4.5em 4.5em", gap: 6, padding: "6px 0", borderTop: `1px solid ${LINE}`, fontSize: "0.84rem" }}
                  >
                    <span style={{ color: TEXT_MAIN, overflowWrap: "anywhere" }}>{r.label}</span>
                    <span style={{ textAlign: "right", color: TEXT_SUB }}>{r.local}</span>
                    <span style={{ textAlign: "right", color: same ? OK_COLOR : DANGER_COLOR, fontWeight: 700 }}>
                      {r.cloud}
                      {same ? " ✓" : ""}
                    </span>
                  </div>
                );
              })}
            </div>
            {phase.ok ? (
              <>
                <p style={{ color: OK_COLOR, fontSize: "0.88rem", fontWeight: 700, margin: "0 0 12px" }}>全部そろってる。切り替えて大丈夫。</p>
                <button type="button" onClick={switchToCloud} style={primaryButtonStyle}>
                  切り替える
                </button>
                <button type="button" onClick={onClose} style={{ ...secondaryButtonStyle, width: "100%", marginTop: 8 }}>
                  今はまだ切り替えない
                </button>
              </>
            ) : (
              <>
                <p style={{ ...errorTextStyle, marginTop: 0 }}>件数がそろってないので、切り替えないでおく。スマホの記録で今まで通り使える。</p>
                <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                  <button type="button" onClick={() => void run()} style={{ ...secondaryButtonStyle, flex: 1 }}>
                    もう一度写す
                  </button>
                  <button type="button" onClick={onClose} style={{ ...secondaryButtonStyle, flex: 1 }}>
                    閉じる
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default CloudMigration;
