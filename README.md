# MarkPress

紙面づくりのための、Windows 用デスクトップアプリです。
文章・表・数式・図・画像を紙の上に自由に並べて、会報、チラシ、名刺、ポスター、企画書などを作り、そのまま PDF や印刷に出せます。ブラウザでも動きます。

![編集画面。左に要素の一覧、中央に紙面、右に設定が並ぶ](docs/images/app.png)

**はじめて使う方は [使い方ガイド](docs/guide.md) をご覧ください。** 画面の見方から入稿用 PDF の作り方まで、画像付きで順に説明しています。

## こんな紙面が作れます

![作例「港町だより」の3ページ。縦書きの読みもの、表、数式、フローチャートを含む](docs/images/sample-pages.png)

上の3ページは、このアプリだけで作った作例です。[`docs/samples/`](docs/samples/) には、用紙サイズや機能ごとのサンプルファイル一式が入っています。アプリの「ファイル」→「開く」で `.dtp` ファイルを読み込むと、実際に触って確かめられます。

| サンプル | 用紙 | 試せる主な機能 |
|---|---|---|
| [`minatomachi-dayori.dtp`](docs/samples/minatomachi-dayori.dtp) | A4 縦（3P＋マスター） | 縦書き・ルビ・枠の連結、回り込み、Markdown 表、LaTeX、Typst、Mermaid |
| [`tenrankai-hagaki.dtp`](docs/samples/tenrankai-hagaki.dtp) / [`tenrankai-atesaki.csv`](docs/samples/tenrankai-atesaki.csv) | はがき（両面2P） | 宛名の縦書き差し込み印刷、塗り足し 3mm・トンボ付きの通信面 |
| [`kisetsu-no-coffee-zine.dtp`](docs/samples/kisetsu-no-coffee-zine.dtp) | 正方形（3P＋マスター） | 2段組み、円形への回り込み、数式入りレシピ表、Mermaid、グループ化スタンプ |
| [`suiri-workshop-poster.dtp`](docs/samples/suiri-workshop-poster.dtp) | A4 横（1P） | 3段ポスター構成、LaTeX 数式、Typst 表、SVG 波形図、Mermaid 図 |
| [`shuryosho.dtp`](docs/samples/shuryosho.dtp) / [`shuryosho.csv`](docs/samples/shuryosho.csv) | A4 縦（1P） | 縦書きの修了証書・飾り枠・印影、CSV による複数名の一括発行 |
| [`harbor-jazz-program.dtp`](docs/samples/harbor-jazz-program.dtp) | Letter 縦（2P＋マスター） | 和欧混植パンフレット、ページをまたぐ横書き連結、塗り足し・トンボ |
| [`nafuda.dtp`](docs/samples/nafuda.dtp) / [`nafuda.csv`](docs/samples/nafuda.csv) | 名刺（1P） | イベント名札のシンプルな CSV 差し込み印刷 |

## 特徴

- **日本語の組版**: 縦書き、ルビ、縦中横（2桁の数字）に対応。長い文章は、複数の枠やページに続けて流し込めます。
- **いろいろな素材を1枚に**: 普通の文章に加えて、Markdown の表、LaTeX の数式、Mermaid の図、Typst の組版、HTML を同じ紙面に置けます。
- **そろえやすい**: ページ、余白、ほかの要素に自動で吸着し、等間隔もガイドで示します。
- **印刷まで一続き**: 文字を選択できる PDF、塗り足しとトンボ、CSV の差し込み印刷に対応しています。
- **作業を失いにくい**: 変更はその PC に自動保存され、以前の版にも戻せます。

## できること

| 分野 | 内容 |
|---|---|
| 要素 | テキスト、Markdown、LaTeX 数式、Typst（デスクトップ版のみ）、HTML、画像、図形6種、Mermaid 図 |
| 用紙 | A4、Letter、はがき、正方形（200mm）、名刺。縦横の切り替え、複数ページ、マスターページ |
| 文字 | 縦書き、ルビ、段組み、図形や画像への回り込み、文字スタイル、枠どうしの連結 |
| 配置 | 移動、拡大縮小、回転、重ね順、整列と等間隔の分配、グループ化、ロック |
| 自動化 | ページ番号や日付などの変数、CSV の差し込み印刷 |
| 保存 | 自動保存、版の履歴（最新20件）、`.dtp` ファイル、マイテンプレート |
| 出力 | PDF（文字を選択可）、印刷、PDF（画像）、PNG |

最初から7種類のテンプレート（履歴書、チラシ、名刺、メニュー表、学会ポスター、ZINE、企画提案書）が入っています。

## 向いていないこと

- **CMYK や特色での入稿**: 出力する色は RGB だけです。必要な場合は、印刷所での変換が可能かを確認してください。
- **長い書籍の制作**: 目次や索引の自動生成、脚注はありません。
- **複数人での同時編集**: データは使っている PC に保存され、共有は `.dtp` ファイルの受け渡しで行います。

細かい制約は、[ガイドの「知っておきたい制約」](docs/guide.md#知っておきたい制約) にまとめています。

## 使いはじめる

**Windows（64ビット）で使う**: [最新版のダウンロードページ](https://github.com/hinatahugu29/DTP-TEST/releases/latest)から、`setup.exe` で終わるファイルをダウンロードして実行します。コード署名をしていないため、Windows の警告が出ることがあります。

### ソースコードから動かす

[Node.js](https://nodejs.org/) が必要です。

```bash
npm install
```

**ブラウザで試す**: 次のコマンドのあと、http://localhost:3000 を開きます。

```bash
npm run dev
```

**Windows 用のインストーラーを作る**: [Rust と Tauri の準備](https://v2.tauri.app/start/prerequisites/)も必要です。できたファイル（EXE と MSI）は `src-tauri/target/release/bundle/` に入ります。

```bash
npm run tauri build
```

デスクトップ版とブラウザ版の違いは次のとおりです。

| | デスクトップ版 | ブラウザ版 |
|---|---|---|
| 文字を選択できる PDF | 「書き出し」→「PDF」で直接保存 | 「印刷」から PDF として保存 |
| Typst 要素 | 使える | 表示できない |
| そのほかの編集機能 | 同じ | 同じ |

## 開発者向け

React 19、TypeScript、Vite、Tailwind CSS v4 で作り、Tauri v2（Rust）でデスクトップアプリにしています。

```bash
npm run tauri dev   # デスクトップアプリとして起動
npm run lint        # 型チェック
npm test            # ユニットテスト
npm run build       # 本番ビルド
```

バージョン番号は `package.json` が基準です（画面表示、保存ファイル、インストーラーに反映されます）。

| 文書 | 内容 |
|---|---|
| [使い方ガイド](docs/guide.md) | 使う人向けの手順 |
| [ARCHITECTURE.md](ARCHITECTURE.md) | 内部のしくみと機能の仕様 |
| [ROADMAP.md](ROADMAP.md) | これまでの開発段階と、次の候補 |

## ライセンス

[MIT License](LICENSE) です。著作権表示とライセンス文を残せば、商用も含めて自由に使用、改変、再配布できます。無保証です。

このアプリで作った紙面の権利は、作った人のものです。使っているライブラリとフォントには、それぞれのライセンスが適用されます。1.5.1 より後の版では、その一覧をインストーラーに同梱します。
