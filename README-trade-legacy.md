# TradeScope

小規模事業者向け輸入市場BI（月額2,980円を目標）。財務省「普通貿易統計」の全国分・品別国別表を e-Stat から取得し、仕入れ市場の変化を月次で可視化する。

## 1. ローカル起動

Node.js 24以上を推奨（追加npmパッケージ不要、ETLでは node:sqlite を使用）。

    npm test
    npm run dev

- http://localhost:4173/ — 従来の年次プレビュー
- http://localhost:4173/monthly.html — 公式統計の月次ダッシュボード

年次プレビューは全日本コーヒー協会「コーヒー生豆の国別輸入数量及び価格の推移（平成27〜令和6）」総括表（https://coffee.ajca.or.jp/pdf/data7-import-gc2024.pdf）。2020〜2024年・6か国の実績。2024年は確々報。月次公式データとは別の画面とし、結合・推計はしない。

## 2. 初回データ取得

    npm run sync:trade

既定で2022年から直近公表年の各年の最新ファイルを再取得する（年始の公表遅れを考慮）。最初の対象はコーヒー生豆（090111000、090112000）、全国輸入・第2部（06〜14類）。品目追加は scripts/trade/config.mjs を変更する。現状はKG単位の輸入品目を想定。

限定取得・障害診断（2026年11月の実在する表IDを指定する例）:

    npm run sync:trade -- --years=2026 --id=2026-06-14:000040552074

年を指定した場合、生成JSON・SQLiteはその年だけになる。正式公開では既定の全年を使用すること。IDを指定しても表題・年・分類を検証する。通常は年ごとのe-Stat掲載ページからファイルIDを自動検出する。CSV公開ファイルを使うのでe-Stat API用 appID は不要。

### 取得・加工フロー

    財務省貿易統計 → e-Stat ファイル一覧 → 年ごとの最新公表CSV
      → 生CSV保全（SHA-256記録）→ スキーマ・累計検証
      → SQLite 正規化ファクト → 月次分析用JSON → Cloudflare Pages

- 財務省公開CSVの1月〜公表月の列だけを明細化し、年累計列を二重加算しない。
- 国別品目別月次の数量はKG列が第1数量・第2数量のどちらかをチェックし、金額（千円）を円へ換算。HS9桁の先頭ゼロを保持。
- 同一国・品目の重複、期間・輸出入区分、不明な単位、不正値、累計との不整合をエラーとする。空欄は無条件に0としない。HG/MTなど他単位の品目や秘匿値は未対応。
- 国名は財務省統計国名符号表で解決。未収録コードはコード表示で残す。
- 全対象年が成功した場合のみ公開用JSONを原子的に差し替える。速報→確報→確定等の修正は年単位で再構築して反映。
- 生CSV・DB・マニフェストは data/runs/<実行ID>/ に保存。公開JSONは public/trade-data.json。両方ともGit管理対象外。

### SQLite

trade_monthly の主キー: (direction, period, hs, country)
quantity_kg / value_yen を整数化して保存。source テーブルは表ID、公表年月、公表日時、URL、ハッシュを管理し、country テーブルは国名を保持する。公開JSONはSQLiteから読み出した事実行と出典情報を含む。

## 3. Cloudflare低コスト運用

現段階は静的な読み取りモデルをCloudflare Pagesに配信し、バッチ処理はGitHub Actionsで実行する。アプリの配信と外部通信・集計を分離し、D1や常時稼働サーバーなしで運用開始可能。無料枠の条件や利用量は実際のアカウントで確認すること。

GitHub Actions: .github/workflows/trade-refresh.yml

- 毎週月曜・金曜の11:17 JST、および手動起動でテスト・データ取得・SQLite生成を実行。
- 取得失敗時にCloudflare配信処理を行わない。前回のデプロイを維持する。
- 生成データ・生CSV・SQLiteはActions成果物に7日間保持する（長期監査用保管は次段階）。
- CloudflareのDirect Upload型Pagesプロジェクト（例: tradescope）を作成する。
- GitHub Secrets: CLOUDFLARE_API_TOKEN（対象アカウントのPages編集権限）、CLOUDFLARE_ACCOUNT_ID。
- GitHub Variables: CLOUDFLARE_PAGES_PROJECT（実際のPagesプロジェクト名）。未設定の場合、Cloudflareへはデプロイせず成果物だけ作成する。
- GitHubの既定ブランチへこのワークフローを配置し、初回はActions画面で手動実行する。Pagesの本番ブランチを一致させる。
- Git連携型Pagesの別自動デプロイを併用する場合、生成JSONが未配置のデプロイで上書きされる恐れがあるため、このワークフローを配信元に統一する。

## 4. 本番化前の確認

現在の状態: ローカルで公式サイトのDNS解決に失敗したため実通信でのCSV取得は未検証。一覧HTML、ファイルURL、CSVヘッダーは公開資料に基づくが、サイトの実HTML・CSV差異がある場合は取得アダプターを修正する。テスト用の合成CSV・HTMLはテスト内のみで用い、実績値として公開しない。

- 最初に上記の限定取得を実行して実ファイルのヘッダー、単位、累計、国コードを確認する。
- 次に既定の全対象年を取得し、統計表と対象年・数量・金額の突合を行う。
- e-Statの利用規約 https://www.e-stat.go.jp/terms-of-use を確認し、出典とTradeScopeによる加工を明示する。
- 長期保管を必要とする原本・過去版はR2等へ保存する。カタログ拡大時はD1等で検索API化し、巨大JSONを配信しない。
- 有料BIの会員登録・権限制御・決済・利用規約・監視通知は未実装。現在の静的JSONは公開アクセス可能なので有料データの保護には使わない。

従来の手動年次CSV更新コマンドも維持: npm run update -- path/to/normalized.csv
