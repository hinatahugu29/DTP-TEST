# MarkPress — 技術・機能仕様書

## 1. 概要

MarkPress は、ブラウザ（および Tauri 製デスクトップアプリ）上で動作する
ドラッグ&ドロップ式の DTP（組版）ツール。テキスト、Markdown、LaTeX 数式、生 HTML、
画像、図形、Mermaid 図といった多様な要素を自由配置し、A4・はがき・名刺などの
ページプリセット上でレイアウトを組み、高品質な PDF / PNG として書き出せる。

- **productName**: `MarkPress`（Tauri identifier: `com.dtp-web-designer.app` ※既存データ互換維持。バージョンは `package.json` に一元化）
- 対象: 学術 CV・イベントフライヤー・名刺・メニュー表・学会ポスター・ZINE・企画提案書など

## 2. 技術スタック

| レイヤ | 技術 |
|---|---|
| UI フレームワーク | React 19 + TypeScript |
| ビルドツール | Vite 6（`@vitejs/plugin-react`） |
| スタイリング | Tailwind CSS v4（`@tailwindcss/vite`） |
| デスクトップ化 | Tauri v2（`src-tauri/`, Rust） |
| 数式レンダリング | KaTeX |
| 図表レンダリング | Mermaid |
| PDF/PNG 生成 | `jspdf` + ブラウザ自身の描画（`utils/pageCapture.ts`。ページのHTMLをSVG画像に包んで描く） |
| アイコン | `lucide-react` |
| フォント | `@fontsource/*`（Inter, Playfair Display, Cormorant Garamond, JetBrains Mono, Space Grotesk） |

パスエイリアス `@/*` はプロジェクトルートを指す（`vite.config.ts` / `tsconfig.json`）。
開発サーバーは `3000` 番ポート固定（`strictPort: true`）。`DISABLE_HMR=true` で
HMR とファイル監視を無効化できる。

## 3. ディレクトリ構成

```
dtp-web-designer/
├─ src/
│  ├─ App.tsx                 # ルートコンポーネント。全アプリ状態と主要ロジックを保持
│  ├─ types.ts                 # DTPElement / Page / Project 等の型とページプリセット定義
│  ├─ components/
│  │  ├─ Toolbar.tsx           # 上部バー（保存/元に戻す/書き出し/ページ設定 等）
│  │  ├─ Sidebar.tsx           # 左パネル（要素追加・レイヤー一覧・ページ一覧・テンプレート）
│  │  ├─ Canvas.tsx            # 中央の編集ビューポート（ドラッグ・リサイズ・回転・選択）
│  │  ├─ Inspector.tsx         # 右パネル（選択要素/ページのプロパティ編集）
│  │  ├─ ElementContent.tsx    # 要素タイプ別の実描画（画面表示・印刷共通）
│  │  ├─ KatexElement.tsx      # LaTeX 要素のレンダリング
│  │  ├─ MermaidElement.tsx    # Mermaid 図のレンダリング
│  │  ├─ LightweightMarkdown.tsx # 独自の軽量 Markdown → HTML パーサー
│  │  └─ ResizeHandle.tsx      # サイドパネル幅のドラッグリサイズ
│  └─ utils/
│     ├─ masterPages.ts        # マスターページ要素の合成ロジック
│     ├─ templates.ts          # 組み込みテンプレート集とプロジェクト初期値
│     └─ renderShape.tsx       # 図形（矩形/円/三角形/線/矢印/星）の SVG 描画
├─ src-tauri/                  # Tauri（Rust）デスクトップシェル設定
├─ vite.config.ts / tsconfig.json / package.json
└─ index.html / metadata.json
```

## 4. データモデル（`types.ts`）

- **`DTPElement`**: キャンバス上の1要素。共通属性（位置・サイズ・回転・不透明度・
  ロック・表示/非表示・所属ページ）に加え、タイプ別のオプション属性を持つ単一の
  フラットな型。
  - `type`: `'text' | 'markdown' | 'latex' | 'html' | 'image' | 'shape' | 'mermaid'`
  - テキスト系共通: フォント、サイズ、太さ、斜体、揃え、行間、字間、色
  - ボックス装飾: 背景色、パディング、角丸、ボーダー、影
  - 画像専用: `imageUrl`、`imageFilters`（明度/コントラスト/彩度/グレースケール/ぼかし）、
    アスペクト比ロック、段組（`columnCount`）、テキスト回り込み（`textWrapEnabled`）
  - 図形専用: `shapeType`（`rectangle | circle | triangle | line | arrow | star`）、`fillColor`
- **`Page`**: `id / name / backgroundColor / isMaster?`。マスターページは背景として
  他ページに合成される特殊ページ。
- **`PagePreset` / `PRESETS`**: `A4 / Letter / Postcard / Square / BusinessCard` の
  px・mm 両方の寸法テーブル（例: A4 = 794×1123px / 210×297mm）。
- **`Project`**: プロジェクト全体（id・名前・プリセット・向き・ページ配列・要素配列・更新日時）。
  実際の永続化フォーマットはこの形に近い JSON（`.dtp` 拡張子）。

## 5. 状態管理とデータフロー

ドキュメントと編集状態は Zustand ストア（`src/store/useDocumentStore.ts`）が保持する。
`App.tsx` がストアを購読し、主要コンポーネントへ Props として渡す。

- **Undo/Redo**: `past` / `future` に `{preset, isLandscape, pages, elements, variables, textStyles}` の
  スナップショットを最大50件保持。更新は必ずイミュータブルに行う（スナップショットは
  コピーではなく参照を共有しているため、直接書き換えると履歴が壊れる）。ドラッグや入力などの
  連続操作は 600ms 以内なら1つの履歴にまとめ、追加・削除・Undo などの単発操作で区切る。
- **自動保存**: IndexedDB（localforage、キー: `dtp_designer_project_v1`）へ 250ms の
  デバウンスで保存。旧 `localStorage` のデータは初回起動時に移行する。失敗時はセッション中
  1回だけ警告して `.dtp` エクスポートを促す。状態はツールバーに常時表示する。
- **版の履歴**（`utils/restorePoints.ts`）: 上書き前（テンプレート適用・消去・読み込み・復元）、
  起動時、10分ごと、手動で IndexedDB に残す。最新20件。変更がなければ残さない。
- **初期ロード**: 保存データがあれば復元。無ければテンプレート集から
  「学術用 CV」を初期デザインとして読み込む。
- **サイドパネル幅**: `dtp_sidebar_w` / `dtp_inspector_w` として `localStorage` に
  個別保存（220〜640px の範囲でクランプ）。

## 6. 主要機能

### 6.1 要素編集（Canvas / Inspector）
- 複数要素をまとめて変更するときは `onUpdateElements`（バッチ）を使う
- ドラッグ移動、8方向リサイズ、回転、レイヤー順序変更（最前面/最背面/1つ上/1つ下）
- ロック・表示切替（個別要素）。ロック済み要素は**選択はできるが移動できない**
  （選択不可にするとインスペクタからロック解除できなくなるため）。削除と一括編集の対象からも外れる
- スナップグリッド（10px 単位）のオン/オフ
- **吸着とガイド**（`utils/snapping.ts`）: ページ・余白・塗り足し・他要素の線のうち最も近いものに
  吸着。隣り合う要素との等間隔も検出し、間隔をmmで表示。複数選択は外枠で判定する
- **文字スタイル**（`utils/textStyles.ts`）: 名前付きの書式。更新すると同じスタイルの要素に
  反映するが、要素側で個別に変えた属性は維持する。ロック中の要素にも反映する
- 矢印キーでのナッジ移動（Shift 押下で10px単位）
- **矩形範囲選択**: ページ余白から左ドラッグでラバーバンド選択。交差判定（内包ではない）、
  Shift で追加選択、ロック/非表示要素は対象外、グループはメンバー1つで全体を選択。
  ドラッグ開始ページ内で完結する（ページ跨ぎの選択は不可）
- **軸固定移動**: 移動ドラッグ中に Shift で、移動量の大きい方の軸にロック（ドラッグ中の
  軸切り替え可）。スナップ・グリッド丸めも固定軸には適用しない
- **キャンバスのパン**: 中ボタンドラッグ / Space + 左ドラッグ
- Esc で選択解除
- キーボードショートカット: コピー(Ctrl/Cmd+C)・貼り付け(V)・複製(D)・削除(Delete/Backspace)・
  全選択(A)・グループ化(G)/解除(Shift+G)・元に戻す(Z)・やり直し(Y または Shift+Z)・全画面(F11)。
  キー比較は `e.key.toLowerCase()` で行う（Shift/CapsLock 時に `e.key` が大文字になるため）
- ショートカット一覧はインスペクタの未選択時（ドキュメント設定）に表示される
- クリップボードから画像を直接貼り付け（選択中の画像要素が1つならその画像を差し替え、
  それ以外は元画像のアスペクト比を保ったまま新規画像要素として挿入）
- マウスホイールで数値/レンジ入力を増減（パネルスクロールと衝突しないよう入力欄限定）

### 6.2 ページ管理（Sidebar）
- ページの追加・複製・並べ替え・削除（最後の1ページは削除不可）
- **マスターページ**: `isMaster: true` のページに配置した要素は、通常ページの
  背景として自動合成される（`masterPages.ts` の `getRenderElementsForPage`）。
  合成された要素は `master-bg-` プレフィックス付きIDでロック状態にされ、
  編集画面・印刷/書き出しの両方で同一ロジックにより一貫して描画される。
- 用紙プリセット切替（A4/Letter/はがき/正方形/名刺）、縦横切替、ズーム（フィット計算あり）
- 余白ガイド表示（mm指定）、グリッド背景表示、カラースウォッチのカスタム管理

### 6.3 要素タイプ別レンダリング（`ElementContent.tsx` ほか）
- **text**: 通常のテキストボックス。縦書き（2桁数字は縦中横）に対応
- **テキストの連結**: 1つの文章を複数の text 要素に流す
  - 先頭の枠が全文を持ち、`nextFrameId` で次の枠を指す（`utils/threads.ts`）。文章の編集は先頭の枠、
    文字の書式は全枠に反映される（`routeThreadChanges`）。枠の削除・複製・貼り付けでも
    文章が消えないよう、必ず `removeElements` / `extractForCopy` を通す
  - 分割は `utils/threadLayout.ts`。変数は枠ごとに展開し、`{{page}}` はその枠のページになる
  - 枠に入る量は `utils/textBox.ts` が非表示DOMで実測する。描画と計測で `textBodyStyle` を
    共有しているので、text 要素の書式を増やすときはここに足す
  - マスターページと通常ページの枠はつなげない。非表示の枠は飛ばして流す
  - 最後の枠からあふれると、画面に表示し、書き出し前にも確認する
- **ルビ**: text / markdown で `｜漢字《かんじ》`（`｜` は全角必須）
- **markdown**: 独自軽量パーサー（`LightweightMarkdown.tsx`）でHTML変換。見出し・
  リスト・テーブル（インライン書式付き）・強調などをサポート
- **latex**: KaTeX によるインライン/ブロック数式レンダリング
- **html**: ユーザー入力の HTML を DOMPurify でサニタイズして描画（カスタムバッジ等）
- **image**: 画像フィルタ（明度/コントラスト/彩度/グレースケール/ぼかし）、段組、
  テキスト回り込みに対応
- **shape**: SVGベースの矩形/円/三角形/線/矢印/星（`renderShape.tsx`）
- **mermaid**: `MermaidElement.tsx` によるフローチャート等の図表描画

### 6.4 テンプレート（`utils/templates.ts`, 約1300行）
組み込みテンプレート一覧:
1. 学術用 CV / レジュメ
2. クリエイティブ イベント・フライヤー
3. モダン ミニマル名刺
4. お洒落カフェのメニュー表
5. 学会・技術展示ポスター
6. スクエア ZINE / フォトエッセイ（複数ページ構成）
7. マスター機能付・企画提案書（マスターページ + 複数本文ページの実例）

各テンプレートはページプリセット・向き・ページ配列・要素生成関数を持ち、
`onLoadTemplate` から選択すると現在のプロジェクトを置き換える（実行前に履歴へpush）。

### 6.5 保存・入出力
- **自動保存**: IndexedDB（前述）
- **JSONエクスポート/インポート**: `.dtp` 拡張子でプロジェクト全体（ページ・要素・
  プリセット・向き）をファイル化・復元。インポート時は `utils/projectFile.ts` で検証
- **印刷所向け設定**（`utils/printLayout.ts`）: 塗り足しとトンボ。PDFと印刷に反映し、PNGは
  仕上がりサイズのまま。紙の端で止まっている要素を検出して警告する
- **差し込み印刷**（`utils/csv.ts`）: CSV（UTF-8 / Shift_JIS）の1行ごとに文書を1部出力。
  個人情報を含みやすいため、データは自動保存にのみ残し `.dtp` と版の履歴には含めない。
  全件分のDOMは出力中だけ作り、`data-pending` がなくなるまで待ってから出力する
- **PDF書き出し（3方式）**:
  0. デスクトップ版: WebView2 の PrintToPdf でベクターPDFを直接保存（`src-tauri/src/pdf_export.rs`）
  1. `window.print()` を用いたブラウザネイティブ印刷 → ベクターPDF（印刷用の
     隠しDOM `#dtp-print-container` を `@media print` で表示、編集UIは非表示）
  2. `utils/pageCapture.ts` でページをラスタライズ（2.5倍密度）し `jspdf` でPDF合成する
     直接エクスポート（進捗表示・エラーハンドリング付き）
- **PNG書き出し**: 各ページを2倍密度でラスタライズし、ページごとに個別PNGとして
  ダウンロード

### 6.6 デスクトップアプリ化（Tauri）
`src-tauri/`（Rust, `tauri.conf.json` identifier: `com.dtp-web-designer.app`）により
`npm run tauri dev` / `npm run tauri build` でネイティブウィンドウ実行・EXE/MSIインストーラー
生成が可能。Vite側は開発サーバーのポート固定（3000, `strictPort`）でTauriとの連携を保証。

`npm run tauri` は `scripts/tauri.mjs` を経由し、`build` のときだけ次の処理を加える。
公開用のインストーラーは、`npx tauri build` ではなく必ず `npm run tauri build` で作る。
- 依存パッケージとフォントのライセンス文を集め（`scripts/notices.mjs`）、`THIRD-PARTY-NOTICES.txt` として
  `LICENSE.txt` とともに同梱する。ライセンス文を用意できない部品があればビルドを止める
- MSI の `upgradeCode` は旧名「dtp-web-designer」のときの値に固定してある。変えると、旧版を残したまま
  別のアプリとして入る。EXE（NSIS）は製品名で見分けるため、旧名の版は上書きされない
- 実行ファイルに埋め込まれるソースのパスを置き換え、ビルドした人のフォルダ名を残さない。
  ビルド後に調べ、ホームフォルダのパスが残っていればエラーにする

## 7. ビルド・実行コマンド

```bash
npm install          # 依存関係インストール
npm run dev           # 開発サーバー起動（http://localhost:3000）
npm run build          # 本番ビルド（vite build）
npm run preview        # ビルド結果のプレビュー
npm run lint           # 型チェックのみ（tsc --noEmit）
npm run tauri dev      # デスクトップアプリとして開発実行
npm run tauri build    # デスクトップアプリ（EXE/インストーラー）のビルド
```

## 8. 既知の制約

- Typst 要素の組版は Rust 側で行うため、ブラウザ実行時は表示できない。
- 「PDF（画像）」は文字を選択できない（必要ならデスクトップ版の「PDF」か「印刷」を使う）。
- PNG・画像PDFでは、他サイトの画像のうち読み取りが許可されていない（CORS）ものは空白になる。
- 回り込みは段組み・縦書きと併用できない。
- 出力はRGBのみ。

今後の予定は `ROADMAP.md` を参照。
