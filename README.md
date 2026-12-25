# DTP Web Designer

直感的なマルチメディア組版・デザインツール。ドラッグ&ドロップでレイアウトを組み、テキスト / Markdown / LaTeX 数式 / Typst / HTML / 画像 / 図形 / Mermaid 図を配置して、高品質な PDF・PNG として書き出せます。

## 主な機能

- **要素**: テキスト、Markdown、LaTeX（KaTeX）、Typst（デスクトップ版のみ）、HTML、画像、図形、Mermaid 図
- **ページ**: A4 / Letter / はがき / 正方形 / 名刺プリセット、縦横切替、複数ページ、マスターページ
- **編集**: ドラッグ移動・リサイズ・回転・重ね順・ロック・表示切替、スナップグリッド、Undo/Redo、コピー&ペースト
- **保存**: IndexedDB への自動保存、`.dtp`（JSON）形式でのエクスポート/インポート
- **出力**: 高解像度 PDF（html2canvas + jsPDF）、ブラウザ印刷によるベクター PDF、PNG エクスポート

## 技術スタック

React 19 + TypeScript + Vite + Tailwind CSS v4。デスクトップアプリとして配布する場合は Tauri v2 を使用します（`src-tauri/`）。

## ローカル実行

**前提**: Node.js

```bash
# 1. 依存関係のインストール
npm install

# 2. 開発サーバの起動（http://localhost:3000）
npm run dev

# 3. 本番ビルド
npm run build
```

デスクトップアプリとして実行する場合:

```bash
npm run tauri dev
```

インストーラー（MSI / EXE）の作成:

```bash
npm run tauri build
```

## テスト

```bash
npm run lint   # 型チェック（strict）
npm test       # ユニットテスト
```

バージョン番号は `package.json` が基準です（画面表示・保存ファイル・インストーラーに反映）。
