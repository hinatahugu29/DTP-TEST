# DTP Web Designer — 技術・機能仕様書

## 1. 概要

DTP Web Designer は、ブラウザ（および Tauri 製デスクトップアプリ）上で動作する
ドラッグ&ドロップ式の DTP（組版）ツール。テキスト、Markdown、LaTeX 数式、生 HTML、
画像、図形、Mermaid 図といった多様な要素を自由配置し、A4・はがき・名刺などの
ページプリセット上でレイアウトを組み、高品質な PDF / PNG として書き出せる。

- **productName**: `dtp-web-designer`（Tauri identifier: `com.dtp-web-designer.app`, version `0.1.0`）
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
| PDF/PNG 生成 | `jspdf` + `html2canvas-pro`（Tailwind v4 の `oklch()`/`lab()`/`color()` 系 CSS カラーをパースできる保守フォーク） |
| アイコン | `lucide-react` |
| アニメーション | `motion`（旧 framer-motion） |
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

すべての状態は `App.tsx` のトップレベルで React の `useState` により保持され、
Props としてバケツリレーされる（外部の状態管理ライブラリは未使用）。

- **Undo/Redo**: `past` / `future` 配列に `{preset, isLandscape, pages, elements}` の
  ディープコピー（`JSON.parse(JSON.stringify(...))`）をスナップショットとして push。
  破壊的操作の直前に `pushToHistory` を呼び、最大50履歴を保持。連続的なドラッグ/
  スライダー操作は履歴を汚さないよう `handleUpdateElement` では history を積まない。
- **自動保存**: `localStorage`（キー: `dtp_designer_project_v1`）へプロジェクト全体を
  JSON でシリアライズして保存。`useTransition` で低優先度書き込みにし、頻繁な更新
  （ドラッグ中など）でも UI をブロックしない。容量超過（`QuotaExceededError`、主に
  base64 画像が原因）はセッション中1回だけ警告してユーザーに `.dtp` エクスポートを促す。
- **初期ロード**: `localStorage` にデータがあれば復元。無ければテンプレート集から
  「学術用 CV」を初期デザインとして読み込む。
- **サイドパネル幅**: `dtp_sidebar_w` / `dtp_inspector_w` として `localStorage` に
  個別保存（220〜640px の範囲でクランプ）。

## 6. 主要機能

### 6.1 要素編集（Canvas / Inspector）
- **複数要素をまとめて変更するときは必ず `onUpdateElements`（バッチ）を使う。**
  `onUpdateElement` はクロージャの `elements` から次の状態を作るため、ループで複数回
  呼ぶと各回が前の結果を捨て、最後の1件しか反映されない。マルチ選択のドラッグ・整列・
  分布・一括編集はこれで壊れていた
- ドラッグ移動、8方向リサイズ、回転、レイヤー順序変更（最前面/最背面/1つ上/1つ下）
- ロック・表示切替（個別要素）。ロック済み要素は**選択はできるが移動できない**
  （選択不可にするとインスペクタからロック解除できなくなるため）
- スナップグリッド（10px 単位）のオン/オフ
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
- ページの追加・複製・削除（最後の1ページは削除不可）
- **マスターページ**: `isMaster: true` のページに配置した要素は、通常ページの
  背景として自動合成される（`masterPages.ts` の `getRenderElementsForPage`）。
  合成された要素は `master-bg-` プレフィックス付きIDでロック状態にされ、
  編集画面・印刷/書き出しの両方で同一ロジックにより一貫して描画される。
- 用紙プリセット切替（A4/Letter/はがき/正方形/名刺）、縦横切替、ズーム（フィット計算あり）
- 余白ガイド表示（mm指定）、グリッド背景表示、カラースウォッチのカスタム管理

### 6.3 要素タイプ別レンダリング（`ElementContent.tsx` ほか）
- **text**: 通常のリッチテキストボックス
- **markdown**: 独自軽量パーサー（`LightweightMarkdown.tsx`）でHTML変換。見出し・
  リスト・テーブル（インライン書式付き）・強調などをサポート
- **latex**: KaTeX によるインライン/ブロック数式レンダリング
- **html**: ユーザー入力の生HTMLをそのまま描画（カスタムバッジ等）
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
- **自動保存**: ブラウザ `localStorage`（前述）
- **JSONエクスポート/インポート**: `.dtp` 拡張子でプロジェクト全体（ページ・要素・
  プリセット・向き）をファイル化・復元。バージョン番号 `1.2.0` を同梱
- **PDF書き出し（2方式）**:
  1. `window.print()` を用いたブラウザネイティブ印刷 → ベクターPDF（印刷用の
     隠しDOM `#dtp-print-container` を `@media print` で表示、編集UIは非表示）
  2. `html2canvas-pro` でページをラスタライズ（2.5倍密度）し `jspdf` でPDF合成する
     直接エクスポート（進捗表示・エラーハンドリング付き）
- **PNG書き出し**: 各ページを2倍密度でラスタライズし、ページごとに個別PNGとして
  ダウンロード

### 6.6 デスクトップアプリ化（Tauri）
`src-tauri/`（Rust, `tauri.conf.json` identifier: `com.dtp-web-designer.app`）により
`npm run tauri dev` / `npm run tauri build` でネイティブウィンドウ実行・EXE/MSIインストーラー
生成が可能。Vite側は開発サーバーのポート固定（3000, `strictPort`）でTauriとの連携を保証。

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

- 状態管理はコンポーネント最上位の `useState` 群のみで、Redux等は未使用。
  ロジックがすべて `App.tsx` に集中しており、同ファイルが肥大化している。
- `localStorage` の容量上限（ブラウザ実装依存、目安5MB程度）を超えると自動保存が
  失敗する。大きな画像を多用するプロジェクトは `.dtp` エクスポートでのファイル保存が必須。
- 生HTML要素はサニタイズなしでそのまま描画されるため、信頼できないHTMLの貼り付けは
  XSSリスクがある（想定利用シーンはローカル単独作業）。
