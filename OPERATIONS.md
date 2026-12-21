# 運用ガイド（スマホだけで回す）

## 全体の流れ
```
スマホのClaudeアプリで「〇〇を直して」「△△を足して」
   ↓ Claudeがコードを直してテスト・ビルド確認 → GitHubにpush
GitHub Actions が自動でテスト → ビルド → Firebase Hosting に公開（2〜3分）
   ↓
スマホのアプリを開き直すと新しい版になる
```

## パソコンの Antigravity でも触るとき（2026-12-21〜）
- 作業ルールは `AGENTS.md`（Antigravity は `.agent/rules/myme.md` と `GEMINI.md` からそこを読む）。
- 始める前に Claude に「Antigravity で作業する」と伝える（同時に触らない）。始める前に `git pull`、終わったら `git push origin main`（push で公開）。

## アプリのURL
**`https://myme-c829c.web.app/`**（旧 MYME と同じ。データはそのまま）
→ Chromeで開いて「︙ → アプリをインストール」。オフラインでも開ける。

## 設定済みのもの
- Firebase Hosting：MYME の Firebase プロジェクト（myme-c829c）
- 公開用の鍵：GitHub の Secrets に `FIREBASE_SERVICE_ACCOUNT` として登録
- Claude の GitHub アプリに myme リポジトリへのアクセスを追加

## データの守り方
- 記録はスマホの中（ブラウザのデータ）にある。Chrome の「サイトのデータを削除」をすると消えるので、ドライブ連携しておく
- ドライブ連携中は15分ごと＋アプリを閉じたときに自動バックアップ（30世代）
- 自分 → 「ファイルに書き出す」で手元にも保存できる。「ファイルから戻す」で読み込み

## Firestore のルール（持ち主だけ）
- ルールの中身はリポジトリの `firestore.rules`。公開用の鍵には反映の権限が無いので、変えたときは Firebase コンソール → Firestore Database → ルール に貼って「公開」

## 困ったとき
- **Actions が赤い**：失敗した画面のURLか、エラーのスクショをClaudeに渡す
- **新しい版にならない**：アプリを一度閉じて開き直す
- **鍵の期限切れ・削除**：Firebaseコンソール → プロジェクトの設定 → サービスアカウント → 新しい秘密鍵 → GitHub の Secrets を更新
