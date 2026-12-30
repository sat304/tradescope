# TradeScope — やさいのねだん探検

スーパーでおうちの人と野菜の値段について話せる、スマートフォン向けWebアプリ。野菜を選ぶと、ここ3か月の全国小売価格と、約1か月前からの変化がわかる。

## ローカル起動

Node.js 24以上を推奨。

    npm test
    npm run dev

[やさいのねだん探検](http://localhost:4173/) を開き、野菜を選ぶとグラフと週ごとの価格を確認できる。「去年の今ごろは？」を開くと、最新週と前年の同じ時期の価格が並ぶ。

価格データは農林水産省の[食品価格動向調査（野菜）](https://www.maff.go.jp/j/zyukyu/anpo/kouri/k_yasai/h22index.html)。全国の税込平均を100gあたりに換算して表示し、特売は含まない。約1か月前の価格には直近の公表値から28日前、前年の価格には最新週の前年同日の前後7日以内で、それぞれ最も近い公表値を使う。

## Cloudflare Pagesの週次更新

[野菜価格の更新ワークフロー](.github/workflows/vegetable-refresh.yml)は毎週火曜17時23分（日本時間）に起動する。GitHub Actionsの画面から手動実行もできる。農林水産省の調査ページからExcelを取得し、表の構成と過去の収録週を検証してから配信用JSONを作る。公表の遅れがある場合はその時点の最新公表週を表示する。

1. Cloudflare PagesでDirect Uploadプロジェクトを作り、本番ブランチ名をGitHubリポジトリの既定ブランチと同じにする。
2. GitHub Actionsの変数に `CLOUDFLARE_VEGETABLE_PAGES_PROJECT`、Secretsに `CLOUDFLARE_API_TOKEN` と `CLOUDFLARE_ACCOUNT_ID` を設定する。
3. 既定ブランチで **Vegetable price refresh** を手動実行し、`https://<プロジェクト名>.pages.dev/` で調査週と野菜ごとの価格推移を確認する。

プロジェクト変数が空の場合は、サイトをGitHub Actionsの成果物として保存する。ローカルでデータを取り直す場合はPowerShell 7で次を実行する。

    pwsh -File scripts/sync-vegetables.ps1 -OutputPath ./public/vegetable-data.json

旧貿易統計の資料は [README-trade-legacy.md](README-trade-legacy.md) を参照。
