# AGENTS.md — TradeScope 開発引き継ぎ

## プロジェクトの目的

TradeScopeは、スーパーで子どもとおうちの人が一緒に野菜の値段の変化を見て、相場観を育てるスマートフォン向けWebアプリ。野菜を選ぶと直近3か月の全国小売価格と、約1か月前からの変化がすぐにわかる。

- 主な画面は日本語。子どもが読める言葉と大きなタップ領域を使う。
- 農林水産省「食品価格動向調査（野菜）」の週次小売価格を100gあたりで表示する。全国平均、調査週、税込、特売除外を伝える。欠測週を推定値で埋めない。
- 子どもの名前や店舗名などの情報を入力する必要はない。
- JavaScript ES Modules、HTML/CSS、PowerShell 7。追加npm依存なし。公開はCloudflare Workersの静的アセット、週次更新はGitHub Actions。
- 旧貿易統計は維持資料に限定する。公開用にステージするのは野菜アプリのファイルだけ。

## 作業と検証

Windows / PowerShell。作業前に `git status --short` と既存ファイルを確認し、ユーザーの変更を維持する。Node.js 24以上を推奨。

    npm test
    npm run dev

トップは http://localhost:4173/ 。`public/index.html`、`public/vegetables.js`、`public/vegetables.css` が画面。比較計算は `public/vegetable-model.js`、データ変換は `scripts/sync-vegetables.ps1`。最新版取得に失敗しても公開済みデータを維持する。

本番公開やGit pushはユーザーの指示を確認する。CloudflareとGitHubの設定、更新検証は README.md を参照。作業完了時は実施したテスト、未検証事項、必要な次の作業を伝える。
