---
name: dtp-web-designer
description: >-
  DTP Web Designer で開ける .dtp プロジェクトファイル（JSON形式）を設計・生成するスキル。
  企画書・報告書・チラシ・フライヤー・名刺・名札・会報・縦書き読み物・学会資料などを
  DTP Web Designer 向けに作成・編集・レイアウト調整したいときに使用する。
---

# DTP Web Designer ファイル作成スキル

このスキルは、**DTP Web Designer**（`dtp-web-designer`）でそのまま開いて編集・PDF/PNG書き出しできる `.dtp` ファイル（UTF-8 JSON）を、最初から整った体裁で生成するためのガイドです。

---

## 1. 最短ワークフロー

1. **用紙・向き・テーマを決める**
   - 用紙プリセット（`A4` / `Letter` / `Postcard` / `Square` / `BusinessCard`）と `isLandscape` を決定する。
   - 配色は「ベース（白/薄色）＋メイン1色＋アクセント1色＋本文ダークグレー（`#1f2937` や `#2f3e46`）」の最大3色に絞る。
2. **ページとマスターページを設計する**
   - 2ページ以上なら `isMaster: true` のマスターページを1つ作り、共通フッター（`{{projectName}}` や `{{page}} / {{pages}}`）と罫線を置く。
   - 繰り返し使う名称・日付・号数は `variables` に登録し、本文中は `{{変数名}}` で参照する。
3. **文字スタイル（`textStyles`）を定義する**
   - 最低でも「見出し」「小見出し」「本文」「注釈」を `textStyles` に定義し、各テキスト要素に `styleId` と同じ書式プロパティを持たせる（後からソフト上で一括変更できる）。
4. **グリッドと座標を計算して `elements` を配置する**
   - 配列の先頭ほど背面、末尾ほど前面。**背景図形・帯・カード枠は必ずテキストより前に配置する**。
   - 要素の `y` 座標と `height` は重ならないように計算する（後述の高さ見積もり式を参照）。
5. **検証スクリプトでチェックする**（Pythonが使える環境の場合）
   - [scripts/validate_dtp.py](./scripts/validate_dtp.py) を実行し、構文・はみ出し・意図しない重なり・スレッド不整合がないか確認する。
   ```bash
   py scripts/validate_dtp.py <生成したファイル.dtp>
   ```

---

## 2. `.dtp` ファイルの必須トップレベル構造

```json
{
  "projectName": "文書タイトル",
  "preset": "A4",
  "isLandscape": false,
  "pages": [
    { "id": "p1", "name": "表紙", "backgroundColor": "#ffffff" },
    { "id": "master", "name": "共通フッター", "backgroundColor": "#ffffff", "isMaster": true }
  ],
  "elements": [],
  "variables": { "発行元": "サンプル株式会社" },
  "textStyles": [
    {
      "id": "st-h1",
      "name": "大見出し",
      "props": {
        "fontFamily": "\"Yu Mincho\", \"YuMincho\", serif",
        "fontSize": 28,
        "fontWeight": "bold",
        "color": "#1c4b5c",
        "lineHeight": 1.35
      }
    }
  ],
  "printSettings": { "bleedMm": 0, "cropMarks": false }
}
```

### 用紙プリセット寸法（`isLandscape: false` 時。`true` の場合は幅・高さが入れ替わる）

| `preset` | 幅 (`width`) | 高さ (`height`) | 実寸 | 推奨余白（左右 / 上下） |
|---|---:|---:|---|---|
| `A4` | `794` px | `1123` px | 210 × 297 mm | 左右 `56` px / 上下 `52` px（本文幅 `682` px） |
| `Letter` | `816` px | `1056` px | 216 × 279 mm | 左右 `56` px / 上下 `52` px（本文幅 `704` px） |
| `Postcard` | `378` px | `559` px | 100 × 148 mm | 左右 `28` px / 上下 `28` px（本文幅 `322` px） |
| `Square` | `756` px | `756` px | 200 × 200 mm | 左右 `48` px / 上下 `48` px（本文幅 `660` px） |
| `BusinessCard` | `344` px | `208` px | 91 × 55 mm | 左右 `24` px / 上下 `20` px（横長が標準） |

> 1 mm ≒ `3.78` px（96 DPI基準）。`BusinessCard` は `isLandscape: false` で横長（344×208）になる点に注意。

---

## 3. 要素タイプ（`type`）の使い分け

| `type` | 用途 | 必須・主要プロパティ |
|---|---|---|
| `text` | 見出し、本文、キャプション、縦書き、スレッド連結 | `text`, `fontFamily`, `fontSize`, `fontWeight`, `color`, `lineHeight`, `textAlign`, `writingMode`, `styleId`, `nextFrameId` |
| `markdown` | 見出し＋箇条書き＋表＋インライン数式 `$...$` のブロック | `text`（Markdown）, `fontSize`, `lineHeight`, `tableHeaderColor`, `codeColor`, `linkColor` |
| `shape` | 背景帯、区切り線、カード枠、アクセント図形 | `shapeType`（`rectangle`/`circle`/`triangle`/`line`/`arrow`/`star`）, `fillColor`, `borderWidth`, `borderStyle`, `borderColor`, `borderRadius` |
| `html` | バッジ、KPIカード、ラベル付き情報ボックスなどの装飾 | `text`（インラインCSS付きHTML）, `backgroundColor`, `padding`, `borderRadius` |
| `latex` | 大きく見せたいディスプレイ数式 | `text`（LaTeX式）, `fontSize`, `color` |
| `typst` | 数式入り表など高度な組版（※デスクトップ版専用） | `text`（Typstソース）, `fontSize`, `color` |
| `mermaid` | フローチャート・シーケンス図・ガントチャート | `text`（Mermaid記法） |
| `image` | 写真・イラスト・SVG（`data:image/svg+xml;base64,...` 埋め込み可） | `imageUrl`, `aspectRatioLocked`, `borderRadius` |

---

## 4. 体裁を一発で整えるための黄金律

### 4.1 座標・高さの見積もり（文字切れ・重なり防止）
- **1行の高さ**：`fontSize * lineHeight`（px）
- **日本語1行あたりの文字数目安**：`floor((width - padding * 2) / (fontSize * 1.05))`
- **必要高さの目安**：`(推定行数 * fontSize * lineHeight) + (padding * 2) + 12`（少し余裕を持たせる）
- **要素間の垂直ギャップ**：
  - 見出し → 本文：`8〜14` px
  - セクション間：`24〜36` px
  - マスターフッターを使う場合、本文は A4 縦なら `y + height <= 1045` に収める（フッターは `y: 1068〜1098`）。

### 4.2 フォント指定のコツ
- 日本語ゴシック（本文・UI・表向け）：`"\"Yu Gothic\", \"YuGothic\", sans-serif"`
- 日本語明朝（見出し・読み物・縦書き向け）：`"\"Yu Mincho\", \"YuMincho\", serif"`
- アプリ内蔵欧文トークン（日本語混在が少ない英語見出し・数値・コード向け）：
  - `"sans-serif"`（Inter） / `"serif"`（Playfair Display） / `"display"`（Space Grotesk） / `"mono"`（JetBrains Mono）

### 4.3 よくあるミス（禁止事項）
- **`shape` の塗りつぶし**：`backgroundColor` ではなく **`fillColor`** を使う（`backgroundColor` は `"transparent"`）。
- **重なり順**：背景帯・区切り線・カード背景は `elements` 配列の**前**に置き、文字を**後ろ**に置く。
- **スレッド連結（`nextFrameId`）**：`type: "text"` のみ有効。全文は**先頭フレームの `text` にだけ**入れ、2枠目以降の `text` は `""` にする。循環参照や複数からの合流は禁止。
- **ルビ記法**：`｜石畳《いしだたみ》`（全角 `｜` と `《》`）。ルビを使う要素は **`lineHeight: 1.7` 以上**にする。
- **縦書き**：`writingMode: "vertical"` は `type: "text"` のみ。`textWrapEnabled` や `columnCount` と併用しない。
- **外部URL画像**：オフラインで表示できなくなるため、装飾グラフィックや図版は `shape`、HTML/CSS、またはインライン SVG（`data:image/svg+xml;base64,...`）を優先する。
- **IDの一意性**：すべての `pages[].id` と `elements[].id` は重複させない。すべての `elements[].pageId` は `pages` に存在する `id` を指定する。

---

## 5. 詳細リファレンスとサンプル

必要に応じて以下を参照してください：
- **全フィールド仕様・組み込み変数・制約一覧**：[references/schema.md](./references/schema.md)
- **用途別レイアウトレシピ（A4企画書 / フライヤー / 名刺 / 縦書き会報 / カラーパレット）**：[references/layout-recipes.md](./references/layout-recipes.md)
- **完成サンプル（A4 企画提案書）**：[examples/minimal-report.dtp](./examples/minimal-report.dtp)
- **自動検証スクリプト**：[scripts/validate_dtp.py](./scripts/validate_dtp.py)
