# `.dtp` ファイル詳細スキーマ仕様

DTP Web Designer の `parseProjectFile`（`src/utils/projectFile.ts`）および `src/types.ts` に準拠した完全仕様です。

---

## 1. トップレベルオブジェクト

| キー | 型 | 必須 | 説明 |
|---|---|:---:|---|
| `projectName` | `string` | 推奨 | 文書名（省略時は「インポートしたドキュメント」） |
| `preset` | `"A4" \| "Letter" \| "Postcard" \| "Square" \| "BusinessCard"` | 必須 | 用紙プリセット（不明値は `A4` にフォールバック） |
| `isLandscape` | `boolean` | 推奨 | `true` で横向き（`width` と `height` が入れ替わる）。既定 `false` |
| `pages` | `Page[]` | **必須** | ページ一覧。**通常ページ（`isMaster` が falsy）が最低1つ必要** |
| `elements` | `DTPElement[]` | **必須** | 全ページの要素配列（配列順＝重なり順。後ろほど前面） |
| `variables` | `Record<string, string>` | 任意 | ドキュメント変数。本文の `{{キー}}` で展開される |
| `textStyles` | `TextStyle[]` | 任意 | 名前付き文字スタイル一覧 |
| `printSettings` | `{ bleedMm: number; cropMarks: boolean }` | 任意 | `bleedMm` は `0`〜`10`（mm）。印刷所入稿時は `bleedMm: 3, cropMarks: true` |

---

## 2. `Page` オブジェクト

| キー | 型 | 必須 | 説明 |
|---|---|:---:|---|
| `id` | `string` | **必須** | 一意のページID（例: `"p1"`, `"p2"`, `"master"`） |
| `name` | `string` | 推奨 | ページ表示名（`{{pageName}}` で参照可能） |
| `backgroundColor` | `string` | 推奨 | 背景色HEX（例: `"#ffffff"`, `"#faf8f5"`） |
| `isMaster` | `boolean` | 任意 | `true` の場合、全通常ページの背面に合成されるマスターページになる |

---

## 3. `DTPElement` オブジェクト

### 3.1 共通プロパティ

| キー | 型 | 必須 | 説明 |
|---|---|:---:|---|
| `id` | `string` | **必須** | 一意の要素ID（例: `"el-1"`） |
| `type` | `ElementType` | **必須** | `"text" \| "markdown" \| "latex" \| "typst" \| "html" \| "image" \| "shape" \| "mermaid"` |
| `pageId` | `string` | **必須** | 所属する `Page.id` |
| `x`, `y` | `number` | **必須** | 左上座標（px、有限数値） |
| `width`, `height` | `number` | **必須** | 幅・高さ（px、正の有限数値） |
| `rotation` | `number` | 推奨 | 回転角度（度）。既定 `0` |
| `opacity` | `number` | 推奨 | 不透明度（`0`〜`1`）。既定 `1` |
| `locked` | `boolean` | 推奨 | 移動固定（背景帯などに便利）。既定 `false` |
| `visible` | `boolean` | 推奨 | 表示/非表示。既定 `true` |
| `groupId` | `string` | 任意 | 同じ `groupId` を持つ要素をグループ化 |

### 3.2 ボックス装飾プロパティ（全要素共通で利用可）

| キー | 型 | 説明 |
|---|---|---|
| `backgroundColor` | `string` | 背景色（`"transparent"` または HEX/RGBA） |
| `padding` | `number` | 内側余白（px） |
| `borderRadius` | `number` | 角丸（px） |
| `borderWidth` | `number` | 枠線の太さ（px） |
| `borderStyle` | `"none" \| "solid" \| "dashed" \| "dotted"` | 枠線の種類 |
| `borderColor` | `string` | 枠線の色 |
| `boxShadow` | `"none" \| "sm" \| "md" \| "lg" \| "xl"` | ドロップシャドウ |
| `alignH` | `"left" \| "center" \| "right"` | ボックス内水平位置 |
| `alignV` | `"top" \| "center" \| "bottom"` | ボックス内垂直位置 |

### 3.3 テキスト / コンテンツ系プロパティ

| キー | 型 | 説明 |
|---|---|---|
| `text` | `string` | 本文（`text`, `markdown`, `latex`, `typst`, `html`, `mermaid` で使用） |
| `fontFamily` | `string` | 書体。トークン（`"sans-serif"`, `"serif"`, `"display"`, `"mono"`）またはCSSフォント列（`"\"Yu Gothic\", \"YuGothic\", sans-serif"` 等） |
| `fontSize` | `number` | 文字サイズ（px） |
| `fontWeight` | `"light" \| "normal" \| "medium" \| "semibold" \| "bold" \| "black"` | 太さ（数値文字列 `"400"`〜`"900"` も可） |
| `fontStyle` | `"normal" \| "italic"` | 斜体 |
| `textAlign` | `"left" \| "center" \| "right" \| "justify"` | 文字揃え |
| `color` | `string` | 文字色HEX |
| `lineHeight` | `number` | 行高（例: 見出し `1.3`、本文 `1.7`〜`1.8`） |
| `letterSpacing` | `number` | 字間（px） |
| `styleId` | `string` | 紐づける `TextStyle.id` |
| `writingMode` | `"horizontal" \| "vertical"` | **text専用**。`"vertical"` で縦書き（2文字英数字・感嘆符は自動縦中横） |
| `nextFrameId` | `string` | **text専用**。文章を流し込む次フレームの `DTPElement.id` |
| `columnCount` | `number` | 段組み数（`1`, `2`, `3`）。回り込み・縦書きと併用不可 |
| `textWrapEnabled` | `boolean` | 回り込み有効化。段組み・縦書きと併用不可 |
| `wrapGap` | `number` | 回り込み時の余白（px） |

### 3.4 Markdown 専用プロパティ

| キー | 型 | 説明 |
|---|---|---|
| `codeColor` | `string` | インラインコードの文字色 |
| `linkColor` | `string` | リンクの文字色 |
| `tableHeaderColor` | `string` | Markdown表のヘッダー行背景色 |

対応構文：見出し（`#`〜`###`）、太字、斜体、コード、リンク、箇条書き（入れ子可）、表、引用、区切り線、インライン数式（`$...$`）、ルビ（`｜漢字《かんじ》`）。

### 3.5 図形（`shape`）専用プロパティ

| キー | 型 | 説明 |
|---|---|---|
| `shapeType` | `"rectangle" \| "circle" \| "triangle" \| "line" \| "arrow" \| "star"` | 図形種別 |
| `fillColor` | `string` | 塗りつぶし色（※ `backgroundColor` ではなくこちらを使う） |

> 細い区切り線を引く場合は `shapeType: "rectangle"`, `height: 1`〜`3`, `fillColor: "#..."`, `borderWidth: 0` が最も安定して描画されます。

### 3.6 画像（`image`）専用プロパティ

| キー | 型 | 説明 |
|---|---|---|
| `imageUrl` | `string` | 画像URL または Data URI（`data:image/svg+xml;base64,...`, `data:image/png;base64,...`） |
| `aspectRatioLocked` | `boolean` | 縦横比固定 |
| `imageFilters` | `{ brightness, contrast, saturate, grayscale, blur }` | フィルタ設定 |

---

## 4. `TextStyle` オブジェクト

```json
{
  "id": "st-body",
  "name": "本文",
  "props": {
    "fontFamily": "\"Yu Gothic\", \"YuGothic\", sans-serif",
    "fontSize": 13,
    "fontWeight": "normal",
    "color": "#2f3e46",
    "lineHeight": 1.75
  }
}
```
`props` に指定できるキー：`fontFamily`, `fontSize`, `fontWeight`, `fontStyle`, `textAlign`, `color`, `lineHeight`, `letterSpacing`。

---

## 5. 組み込み変数（登録不要で使える）

| 変数 | 展開内容 |
|---|---|
| `{{page}}` | 現在のページ番号（1始まり） |
| `{{pages}}` | 通常ページの総数 |
| `{{pageName}}` | 現在のページ名 |
| `{{projectName}}` | 文書名 |
| `{{dateJP}}` | 今日の日付（例: `2026年12月25日`） |
| `{{date}}` | 今日の日付（例: `2026-12-25`） |
| `{{year}}` / `{{month}}` / `{{day}}` | 年・月・日 |
| `{{キー \| デフォルト値}}` | 変数が未定義時のフォールバック |

---

## 6. 制約事項

- 色空間は **RGB のみ**（CMYK・特色は非対応）。
- 用紙サイズは5種のプリセット固定（自由寸法は不可）。
- `typst` 要素はデスクトップ版（Tauri）専用（ブラウザ版では非表示）。
- 印刷所入稿（`bleedMm: 3, cropMarks: true`）で端まで背景を敷く場合、背景要素は `-12` px 程度はみ出させて配置すると塗り足しまで届く（3mm ≒ 11.3px）。
