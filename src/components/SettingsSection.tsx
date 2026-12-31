// src/components/SettingsSection.tsx — 設定（2026-12-19：「自分」画面から分けた）
//
// 記録の保存先（この端末 / クラウド）、Google ドライブのバックアップ、ファイルへの書き出し・読み込み、ログアウト。
import React, { useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { useLifeStore } from "../domain/LifeStoreContext";
import { useDriveSync } from "../hooks/useDriveSync";
import { useBackClose } from "../hooks/useBackClose";
import { getMigratedAt, getStorageMode, setStorageMode } from "../infrastructure/storageMode";
import { toFileTimestamp } from "../utils/dateUtils";
import type { DriveBackupFile } from "../infrastructure/GoogleDriveService";
import { restoreInto } from "../infrastructure/restore";
import { downloadJson } from "../utils/download";
import SectionHeader from "./SectionHeader";
import CloudMigration from "./CloudMigration";
import GeminiSettings from "./ai/GeminiSettings";
import ReadingImportCard from "./ReadingImportCard";
import PeopleImportCard from "./people/PeopleImportCard";
import ServerBackupCard from "./ServerBackupCard";
import SwitchSettingsCard from "./SwitchSettingsCard";
import ChangelogPage from "./ChangelogPage";
import ExportPage from "./export/ExportPage";
import { CURRENT_VERSION } from "../changelog";
import {
  outerStyle, scrollAreaStyle, contentMaxWidth, cardStyle,
  primaryButtonStyle, secondaryButtonStyle, errorTextStyle,
  DANGER_COLOR, ACCENT, TEXT_MAIN, SECTION_COLORS, TEXT_MUTED, TEXT_SUB,
} from "./uiStyles";

type Props = { onBack: () => void };

const SettingsSection: React.FC<Props> = ({ onBack }) => {
  const { user, logout } = useAuth();
  const store = useLifeStore();
  const drive = useDriveSync();
  const [migrating, setMigrating] = useState(false);
  const [changelog, setChangelog] = useState(false);
  useBackClose(changelog, () => setChangelog(false));
  const [exporting, setExporting] = useState(false);
  useBackClose(exporting, () => setExporting(false));
  const [error, setError] = useState<string | null>(null);
  const cloud = getStorageMode() === "cloud";
  const migratedAt = getMigratedAt();
  const busy = drive.busy;
  useBackClose(migrating, () => setMigrating(false));

  const handleLocalExport = async (): Promise<void> => {
    if (!user) return;
    try {
      const data = await store.exportAllData();
      downloadJson(`MYME_Backup_${toFileTimestamp()}.json`, data);
    } catch (exportError) {
      console.error(exportError);
      setError("書き出しに失敗しました");
    }
  };

  /** 書き出したファイル（旧 MYME のものも可）から戻す。今の記録は置き換わる */
  const handleLocalImport = async (file: File): Promise<void> => {
    if (!user) return;
    if (!window.confirm(`「${file.name}」の内容で、今の記録を置き換えます（先に今の記録をファイルに残します）。よろしいですか？`)) return;
    try {
      setError(null);
      const data: unknown = JSON.parse(await file.text());
      await restoreInto(store, data);
      window.alert("読み込みました。画面を開き直します。");
      window.location.reload();
    } catch (importError) {
      console.error(importError);
      setError(importError instanceof Error ? `読み込みに失敗しました：${importError.message}` : "読み込みに失敗しました");
    }
  };

  return (
    <div style={outerStyle}>
      <SectionHeader title="設定" onBack={onBack} accentColor={SECTION_COLORS.profile} />
      <div style={scrollAreaStyle}>
        <div style={{ width: "100%", maxWidth: contentMaxWidth, display: "flex", flexDirection: "column", gap: 12, paddingBottom: 40 }}>
          {error && <p style={errorTextStyle}>{error}</p>}
            <div style={{ ...cardStyle, margin: "16px 0 0", padding: 16 }}>
              <div style={{ color: TEXT_MAIN, fontWeight: 700, fontSize: "0.95rem", marginBottom: 6 }}>記録の保存先</div>
              {cloud ? (
                <>
                  <p style={{ fontSize: "0.82rem", color: TEXT_SUB, margin: "0 0 10px", lineHeight: 1.7 }}>
                    クラウド（Firestore）に自動で保存中{migratedAt ? `（${new Date(migratedAt).toLocaleDateString()}に移した）` : ""}。移す前のスマホの記録も消さずに残してある。
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      if (
                        window.confirm(
                          "スマホの中の記録（クラウドに移した時点のもの）に戻す？\nクラウドに移してから書いた分は、戻した先には入ってない（クラウドには残る）。",
                        )
                      ) {
                        setStorageMode("local");
                        window.location.reload();
                      }
                    }}
                    style={{ ...secondaryButtonStyle, width: "100%", fontSize: "0.78rem", color: TEXT_MUTED }}
                  >
                    スマホの記録に戻す
                  </button>
                </>
              ) : (
                <>
                  <p style={{ fontSize: "0.82rem", color: TEXT_SUB, margin: "0 0 10px", lineHeight: 1.7 }}>
                    今はこのスマホの中だけ。クラウドに移すと保存が自動になる。
                  </p>
                  <button type="button" onClick={() => setMigrating(true)} style={{ ...secondaryButtonStyle, width: "100%", color: ACCENT, borderColor: ACCENT }}>
                    クラウドに移す
                  </button>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setExporting(true)}
              style={{ ...cardStyle, margin: "16px 0 0", padding: "14px 16px", display: "flex", alignItems: "center", gap: 10, textAlign: "left", color: TEXT_MAIN, cursor: "pointer" }}
            >
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontWeight: 700, fontSize: "0.95rem" }}>AIに渡すファイルを作る</span>
                <span style={{ display: "block", marginTop: 3, fontSize: "0.78rem", lineHeight: 1.6, color: TEXT_SUB }}>期間を選んで、記録を文字のファイル1つにする</span>
              </span>
              <span style={{ color: TEXT_MUTED }}>›</span>
            </button>

            <SwitchSettingsCard />
            <GeminiSettings />
            <ReadingImportCard />
            <PeopleImportCard />

            <div style={{ ...cardStyle, margin: "16px 0 0", padding: 16 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8, color: TEXT_MAIN, fontWeight: 700, fontSize: "0.95rem" }}>
                <span>Googleドライブのバックアップ</span>
              </div>

              {drive.message && <p style={{ fontSize: "0.8rem", color: TEXT_MUTED, marginTop: 0 }}>{drive.message}</p>}

              {!drive.configured ? (
                <p style={{ fontSize: "0.8rem", color: TEXT_MUTED, margin: 0 }}>
                  ドライブ連携の設定が見つからないため利用できません。
                </p>
              ) : !drive.ready ? (
                <p style={{ fontSize: "0.8rem", color: TEXT_MUTED, margin: 0 }}>Google の読み込み中...</p>
              ) : !drive.signedIn ? (
                <button
                  type="button"
                  onClick={() => void drive.connect()}
                  disabled={busy}
                  style={{ ...secondaryButtonStyle, width: "100%", color: ACCENT, borderColor: ACCENT }}
                >
                  Googleアカウントと連携する
                </button>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <button
                    type="button"
                    onClick={() => void drive.backupNow({ label: "Manual" })}
                    disabled={busy}
                    style={primaryButtonStyle}
                  >
                    今すぐバックアップを作成
                  </button>
                  <button
                    type="button"
                    onClick={() => void drive.restoreLatest()}
                    disabled={busy}
                    style={secondaryButtonStyle}
                  >
                    ドライブの最新バックアップから戻す
                  </button>
                  <PastBackups drive={drive} busy={busy} />
                  <button
                    type="button"
                    onClick={drive.disconnect}
                    style={{ ...secondaryButtonStyle, fontSize: "0.7rem", color: TEXT_MUTED }}
                  >
                    連携を解除
                  </button>
                </div>
              )}
            </div>
            {getStorageMode() === "cloud" && <ServerBackupCard driveReady={drive.signedIn} />}

            <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
              <button type="button" onClick={() => void handleLocalExport()} style={{ ...secondaryButtonStyle, flex: 1, fontSize: "0.8rem" }}>
                ファイルに書き出す
              </button>
              <label style={{ ...secondaryButtonStyle, flex: 1, fontSize: "0.8rem", textAlign: "center" }}>
                ファイルから戻す
                <input
                  type="file"
                  accept="application/json,.json"
                  style={{ display: "none" }}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) void handleLocalImport(file);
                  }}
                />
              </label>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                onClick={() => void logout()}
                style={{ ...secondaryButtonStyle, flex: 1, borderColor: DANGER_COLOR, color: DANGER_COLOR, fontSize: "0.8rem" }}
              >
                ログアウト
              </button>
            </div>
            <button
              type="button"
              onClick={() => setChangelog(true)}
              style={{ ...cardStyle, margin: "16px 0 0", padding: "14px 16px", display: "flex", alignItems: "center", textAlign: "left", color: TEXT_MAIN, cursor: "pointer" }}
            >
              <span style={{ fontWeight: 700, fontSize: "0.95rem" }}>改訂履歴</span>
              <span style={{ marginLeft: 8, fontSize: "0.8rem", color: TEXT_MUTED }}>v{CURRENT_VERSION}</span>
              <span style={{ marginLeft: "auto", color: TEXT_MUTED }}>›</span>
            </button>
            <p style={{ textAlign: "center", fontSize: "0.7rem", color: TEXT_MUTED, marginTop: 20 }}>MYME v{CURRENT_VERSION}・ビルド {__BUILD_TIME__}</p>
            {changelog && <ChangelogPage onClose={() => setChangelog(false)} />}
            {exporting && <ExportPage onClose={() => setExporting(false)} />}
        </div>
      </div>
      {migrating && <CloudMigration onClose={() => setMigrating(false)} />}
    </div>
  );
};

export default SettingsSection;

/** 前のバックアップを日付で選んで戻す（直近は毎日、それより前は月ごとに残っている） */
function PastBackups({ drive, busy }: { drive: ReturnType<typeof useDriveSync>; busy: boolean }) {
  const [list, setList] = useState<DriveBackupFile[] | null>(null);
  const [pick, setPick] = useState("");
  const [loading, setLoading] = useState(false);

  const open = async () => {
    setLoading(true);
    try {
      const files = await drive.listBackups();
      setList(files);
      setPick(files[1]?.id ?? files[0]?.id ?? "");
    } catch {
      setList([]);
    } finally {
      setLoading(false);
    }
  };

  if (!list) {
    return (
      <button type="button" onClick={() => void open()} disabled={busy || loading} style={secondaryButtonStyle}>
        {loading ? "読み込み中..." : "前のバックアップを選んで戻す"}
      </button>
    );
  }
  if (list.length === 0) return <p style={{ fontSize: "0.8rem", color: TEXT_MUTED, margin: 0 }}>バックアップが見つかりませんでした</p>;

  const label = (f: DriveBackupFile) => {
    const d = new Date(f.createdTime);
    const when = Number.isNaN(d.getTime()) ? f.createdTime : d.toLocaleString("ja-JP", { year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
    return `${when}${/Manual/.test(f.name) ? "（手動）" : ""}`;
  };
  const target = list.find((f) => f.id === pick);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <select value={pick} onChange={(e) => setPick(e.target.value)} style={{ padding: 8, borderRadius: 8, background: "transparent", color: TEXT_MAIN, border: "1px solid #3a3530" }}>
        {list.map((f) => (
          <option key={f.id} value={f.id}>
            {label(f)}
          </option>
        ))}
      </select>
      <button type="button" onClick={() => target && void drive.restoreFrom(target)} disabled={busy || !target} style={secondaryButtonStyle}>
        この日のバックアップで戻す
      </button>
      <p style={{ fontSize: "0.72rem", color: TEXT_MUTED, margin: 0 }}>直近1日は全部、7日までは1日1つ、それより前は1か月に1つ残しています。写真と動画は元々ドライブにあるので、バックアップは文字のデータだけです。</p>
    </div>
  );
}
