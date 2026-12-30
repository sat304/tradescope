# TradeScope — やさいのねだん探検

スーパーでおうちの人と野菜の値段について話せる、スマートフォン向けWebアプリ。野菜を選ぶと、ここ3か月の全国小売価格と、約1か月前からの変化がわかる。

## ローカル起動

Node.js 24以上を推奨。

    npm test
    npm run dev

[やさいのねだん探検](http://localhost:4173/) を開き、野菜を選ぶとグラフと週ごとの価格を確認できる。「去年の今ごろは？」を開くと、最新週と前年の同じ時期の価格が並ぶ。

価格データは農林水産省の[食品価格動向調査（野菜）](https://www.maff.go.jp/j/zyukyu/anpo/kouri/k_yasai/h22index.html)。全国の税込平均を100gあたりに換算して表示し、特売は含まない。約1か月前の価格には直近の公表値から28日前、前年の価格には最新週の前年同日の前後7日以内で、それぞれ最も近い公表値を使う。

## Cloudflare Workersの週次更新

[野菜価格の更新ワークフロー](.github/workflows/vegetable-refresh.yml)は毎週火曜17時23分（日本時間）に起動する。GitHub Actionsの画面から手動実行もできる。農林水産省の調査ページからExcelを取得し、表の構成と過去の収録週を検証してから配信用JSONを作る。公表の遅れがある場合はその時点の最新公表週を表示する。

GitHub Actionsは、検証済みの `public/vegetable-data.json` に差分がある場合だけ既定ブランチにコミットし、そのデータで `yasaitanken` Workerを配信する。CloudflareのGit連携によるビルドも、同じコミット済みデータを使う。

GitHub ActionsのSecretsに、対象アカウントの `CLOUDFLARE_ACCOUNT_ID` とWorkers配信用の `CLOUDFLARE_API_TOKEN` を登録する。手動更新は既定ブランチで **Vegetable price refresh** を実行する。ワークフローが[公開中のWorker](https://yasaitanken.mokkodev.workers.dev/)のJSONとプライバシーポリシーを確認する。手動実行で `validate_only` を選ぶと、Workerへの接続とビルドを確認できる。

更新前に公開中のデータを照合する。取得や検証に失敗した場合はデータをコミットしない。生成したサイト一式はGitHub Actionsの成果物として保存する。

配信対象の静的ファイルは `npm run build:vegetables` で `vegetable-site/` に生成できる。ローカルでデータを取り直す場合はPowerShell 7で次を実行する。

    pwsh -File scripts/sync-vegetables.ps1 -OutputPath ./public/vegetable-data.json

旧貿易統計の資料は [README-trade-legacy.md](README-trade-legacy.md) を参照。
