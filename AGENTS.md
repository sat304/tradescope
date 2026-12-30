# AGENTS.md — TradeScope 開発引き継ぎ

## プロジェクトの目的

TradeScopeは、スーパーで子どもとおうちの人が一緒に野菜の値段を調べ、相場観を育てるスマートフォン向けWebアプリ。最優先の体験は「野菜を選ぶ → 全国の平均より高いか安いか予想する → 同じ重さでくらべる」。

- 主な画面は日本語。子どもが読める言葉、大きなタップ領域、数字入力用のキーボードを使う。
- 農林水産省「食品価格動向調査（野菜）」の週次小売価格を使用する。全国平均、調査週、税込、特売除外を伝える。平年相場を期間の違う価格や個別店舗の価格と混同しない。
- 子どもの名前や店舗名などの情報は不要。現状、重量と価格はブラウザ内だけで処理する。
- JavaScript ES Modules、HTML/CSS、PowerShell 7。追加npm依存なし。公開はCloudflare Pages、週次更新はGitHub Actions。
- 旧貿易統計は維持資料に限定する。公開用にステージするのは野菜アプリのファイルだけ。

## 作業と検証

Windows / PowerShell。作業前に `git status --short` と既存ファイルを確認し、ユーザーの変更を維持する。Node.js 24以上を推奨。

    npm test
    npm run dev

トップは http://localhost:4173/ 。`public/index.html`、`public/vegetables.js`、`public/vegetables.css` が画面。比較計算は `public/vegetable-model.js`、データ変換は `scripts/sync-vegetables.ps1`。最新版取得に失敗しても公開済みデータを維持する。

本番公開やGit pushはユーザーの指示を確認する。CloudflareとGitHubの設定、更新検証は README.md を参照。作業完了時は実施したテスト、未検証事項、必要な次の作業を伝える。
