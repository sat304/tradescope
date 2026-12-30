# TradeScope — やさいのねだん探検

スーパーでおうちの人と野菜を選び、値札が全国の平均より安いか高いかを予想するスマートフォン向けWebアプリ。重さと税込価格を入れると、同じ重さの全国平均と平年相場の目安を表示する。入力はブラウザ内で処理する。

## ローカル起動

Node.js 24以上を推奨。

    npm test
    npm run dev

[やさいのねだん探検](http://localhost:4173/) を開く。初めて試すときは「お店に行く前に、見本で練習する」から始められる。税込価格を同じ重さに換算し、全国平均との差が5％以内なら「同じくらい」と表示する。

価格データは農林水産省の[食品価格動向調査（野菜）](https://www.maff.go.jp/j/zyukyu/anpo/kouri/k_yasai/h22index.html)。全国の調査店舗の平均で、特売価格は含まれない。平年相場は公表された平年比から求める概算。最新週に調査値がない野菜は、最初の選択画面に表示しない。

## Cloudflare Pagesの週次更新

[野菜価格の更新ワークフロー](.github/workflows/vegetable-refresh.yml)は毎週火曜17時23分（日本時間）に起動する。GitHub Actionsの画面から手動実行もできる。農林水産省の調査ページからExcelを取得し、表の構成と過去の収録週を検証してから配信用JSONを作る。公表の遅れがある場合はその時点の最新公表週を表示する。

1. Cloudflare PagesでDirect Uploadプロジェクトを作り、本番ブランチ名をGitHubリポジトリの既定ブランチと同じにする。
2. GitHub Actionsの変数に `CLOUDFLARE_VEGETABLE_PAGES_PROJECT`、Secretsに `CLOUDFLARE_API_TOKEN` と `CLOUDFLARE_ACCOUNT_ID` を設定する。
3. 既定ブランチで **Vegetable price refresh** を手動実行し、`https://<プロジェクト名>.pages.dev/` で調査週と練習操作を確認する。

プロジェクト変数が空の場合は、サイトをGitHub Actionsの成果物として保存する。ローカルでデータを取り直す場合はPowerShell 7で次を実行する。

    pwsh -File scripts/sync-vegetables.ps1 -OutputPath ./public/vegetable-data.json

旧貿易統計の資料は [README-trade-legacy.md](README-trade-legacy.md) を参照。
