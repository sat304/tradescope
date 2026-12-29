# TradeScope — 不動産価格比較

売出価格を入力し、過去の類似不動産取引と比較するWebアプリ。旧貿易統計プロトタイプから不動産に方向転換。

## ローカル起動

Node.js 24以上を推奨。

    npm test
    npm run dev

http://localhost:4173/ を開く。取得済みデータがない場合は、架空の「デモ市（架空）」で操作を試せる。デモの価格・地域・取引は実在しない。

## 価格比較の仕組み

- 戸建て、マンション、住宅地の土地を別々に集計。
- 同一市区町村・物件タイプ・指定地区（または市全体）・最新データから3年/5年相当を選択。
- 土地/専有面積±30%、戸建ては延床面積も±30%、建築年±10年で類似取引を抽出。
- 戸建ての指標は類似取引の総額中央値。他の2種別は面積単価×入力面積の中央値。
- 売出価格との差額・割合、中央50%（第1〜第3四分位）の価格帯、分布、取引例を表示。
- 5件未満では中央値や価格差を表示しない。抽出件数と元データを確認できる。
- 売出価格などの入力はブラウザ内で処理し、サーバーへ送信しない。
- 不動産鑑定や正確な査定を行うサービスではない。取引価格は品質、売却事情、新築/中古、リフォーム、立地などの差を含む。土地建物データは厳密な建物形式を保証しない。

## 公式データ取得

国土交通省「不動産情報ライブラリ」XIT001 APIを利用する。
API利用申請: https://www.reinfolib.mlit.go.jp/api/request/
API仕様: https://www.reinfolib.mlit.go.jp/help/apiManual/xit001/
利用規約: https://www.reinfolib.mlit.go.jp/help/termsOfUse/

APIキーはブラウザやGitへ含めない。PowerShellでは環境変数で設定する。

    $env:REINFOLIB_API_KEY = "発行されたAPIキー"
    npm run sync:property

既定の対象は佐久市（20217）と世田谷区（13112）の直近5暦年。取得対象コードは変更できる。

    npm run sync:property -- --cities=20217,13112 --years=2024,2025,2026

既定では不動産取引価格情報 (01) のみを取得する。これは取引当事者へのアンケート等による実取引価格情報であり、売出価格ではない。ただし全取引を網羅せず、価格は丸められている。

成約価格情報を検証したい場合は別の取得モード（同一パブリックカタログを置き換える）で取得する。

    npm run sync:property -- --cities=13112 --years=2024,2025 --classification=02

同じデータセット内で2種類の価格区分を混在させない。住宅用途のみを絞り込んで比較する（戸建ての用途は住宅、土地の地域は住宅地、マンションは明示された非住宅用途を除外）。欠測・上限表記の面積や不明な建築年等を除外し、件数を記録する。

APIの利用規約は公開前に確認すること。取得時にはリクエストを1秒以上空ける。特定個人や物件の詳細住所を推定しない。

### データ基盤

- 生データ：data/property-runs/<実行ID>/ に自治体・年単位で保存
- 公開用データ：public/property-data/ に市区町村単位のJSONを生成
- catalog.json が新しい世代の全データセットを参照する
- 取得・検証が完了してからカタログを更新する。途中のエラーでは旧カタログを維持
- 生データと生成データはGitから除外。ローカルの旧世代データは残るため、運用規模拡大時は別途保管・整理ポリシーを設定

## Cloudflareでの自動更新

GitHub Actions: .github/workflows/property-refresh.yml（月1回、手動実行も可能）

GitHub Secrets:
- REINFOLIB_API_KEY — 国土交通省のAPIキー
- CLOUDFLARE_API_TOKEN — Pagesへの編集権限
- CLOUDFLARE_ACCOUNT_ID

GitHub Variables:
- PROPERTY_CITIES — 取得対象市区町村コードのカンマ区切り（任意）
- CLOUDFLARE_PAGES_PROJECT — Direct Upload型Pagesプロジェクト名。未設定時は自動配信せずデータ成果物だけ保存。

Cloudflare Pagesの本番ブランチとGitHubの既定ブランチを一致させる。成果物を7日間保管。静的配信で運用を開始し、利用自治体やデータ量の拡大後にDB・検索API・永続アーカイブを検討する。

公式APIのキーが未設定なので、実取得・実データの比較検証は現時点で未完了。公開・課金・会員機能も未実施。UIはサンプルモードで操作確認できる。

## 旧TradeScope（貿易統計）

旧年次画面は /legacy.html、旧月次画面は /monthly.html として保存。旧データ・取得コード・テストは維持。旧定期実行は .github/workflows/trade-refresh.yml.disabled に変更し無効化済み。旧仕様は README-trade-legacy.md を参照。
