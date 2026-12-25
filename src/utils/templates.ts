import { Project, DTPElement, Page } from '../types';

export const createInitialProject = (name: string, preset: 'A4' | 'Letter' | 'Postcard' | 'Square' | 'BusinessCard'): Project => {
  return {
    id: 'project-default',
    name,
    preset,
    isLandscape: false,
    pages: [{ id: 'page-1', name: 'ページ 1', backgroundColor: '#ffffff' }],
    elements: [],
    updatedAt: new Date().toISOString()
  };
};

export const TEMPLATES: { name: string; description: string; preset: 'A4' | 'Letter' | 'Postcard' | 'Square' | 'BusinessCard'; isLandscape: boolean; elements: (pageId: string) => DTPElement[]; pages: Page[] }[] = [
  {
    name: '学術用 CV / レジュメ',
    description: 'Markdown、LaTeX数式、HTMLを駆使した、研究者・技術者向けのエレガントなA4履歴書テンプレート。',
    preset: 'A4',
    isLandscape: false,
    pages: [
      { id: 'cv-page-1', name: 'ページ 1', backgroundColor: '#ffffff' }
    ],
    elements: (pageId: string) => [
      // Header Accent Line
      {
        id: 'cv-el-1',
        type: 'shape',
        pageId,
        x: 40,
        y: 40,
        width: 714,
        height: 6,
        rotation: 0,
        opacity: 1,
        locked: false,
        visible: true,
        shapeType: 'rectangle',
        fillColor: '#1e3a8a', // Dark Navy
        borderRadius: 3
      },
      // Name (Text Element)
      {
        id: 'cv-el-2',
        type: 'text',
        pageId,
        x: 40,
        y: 60,
        width: 450,
        height: 70,
        rotation: 0,
        opacity: 1,
        locked: false,
        visible: true,
        text: '山田 太郎, Ph.D.',
        fontFamily: 'serif',
        fontSize: 32,
        fontWeight: 'bold',
        color: '#1e293b',
        textAlign: 'left'
      },
      // Contact info (HTML element)
      {
        id: 'cv-el-3',
        type: 'html',
        pageId,
        x: 500,
        y: 60,
        width: 254,
        height: 90,
        rotation: 0,
        opacity: 1,
        locked: false,
        visible: true,
        text: `<div style="font-family: monospace; font-size: 11px; text-align: right; color: #475569; line-height: 1.6;">
  <strong>Email:</strong> t.yamada@univ.edu<br/>
  <strong>Web:</strong> yamada-lab.org<br/>
  <strong>TEL:</strong> +81-3-1234-5678<br/>
  <strong>Office:</strong> 東棟401号室
</div>`,
        backgroundColor: '#f8fafc',
        padding: 8,
        borderRadius: 6,
        borderWidth: 1,
        borderStyle: 'solid',
        borderColor: '#e2e8f0'
      },
      // Title / Subtitle
      {
        id: 'cv-el-4',
        type: 'text',
        pageId,
        x: 40,
        y: 115,
        width: 400,
        height: 30,
        rotation: 0,
        opacity: 1,
        locked: false,
        visible: true,
        text: '計算科学・数理モデリング専攻 准教授',
        fontFamily: 'sans-serif',
        fontSize: 16,
        fontWeight: 'medium',
        color: '#475569'
      },
      // Column Left (Markdown: Summary and Experience)
      {
        id: 'cv-el-5',
        type: 'markdown',
        pageId,
        x: 40,
        y: 180,
        width: 420,
        height: 880,
        rotation: 0,
        opacity: 1,
        locked: false,
        visible: true,
        text: `### 略歴 & 研究概要
非線形微分方程式の数値解法およびデータ駆動型科学への応用について研究しています。物理的対称性を保存するニューラルネットワークスキームの開発を主導しています。

---

### 学職歴
* **2023年 - 現在**: 〇〇大学計算科学研究センター 准教授
* **2019年 - 2023年**: △△研究所 上級研究員
* **2016年 - 2019年**: 〇〇大学 助教 (情報理工学)
* **2016年**: 〇〇大学大学院 博士後期課程修了 (博士・理学)

---

### 主な担当講義
1. **数理統計学特論** (大学院)
2. **数値計算基礎 & 演習** (学部3年)
3. **プログラミング応用 (Python/C++)**

---

### 受賞・外部資金
* 2024年: 科学技術分野の文部科学大臣表彰 若手科学者賞
* 2022年 - 2025年: 科研費 若手研究「物理情報駆動型AIの構築」
`,
        fontFamily: 'sans-serif',
        fontSize: 13,
        lineHeight: 1.5,
        color: '#334155'
      },
      // Column Right (LaTeX: Research Formulas, publication & education)
      {
        id: 'cv-el-6',
        type: 'markdown',
        pageId,
        x: 480,
        y: 180,
        width: 274,
        height: 380,
        rotation: 0,
        opacity: 1,
        locked: false,
        visible: true,
        text: `### 代表的な数理モデル
我々のプロジェクトで解析している基本方程式（非線形波動方程式の分散項追加型）は以下の通りです：`,
        fontFamily: 'sans-serif',
        fontSize: 13,
        lineHeight: 1.5,
        color: '#334155'
      },
      // LaTeX block (Equation)
      {
        id: 'cv-el-7',
        type: 'latex',
        pageId,
        x: 480,
        y: 280,
        width: 274,
        height: 110,
        rotation: 0,
        opacity: 1,
        locked: false,
        visible: true,
        text: `\\frac{\\partial^2 u}{\\partial t^2} - c^2 \\Delta u + \\beta u^3 = \\gamma \\frac{\\partial \\Delta u}{\\partial t}`,
        backgroundColor: '#f1f5f9',
        borderRadius: 4,
        padding: 10,
        borderWidth: 1,
        borderStyle: 'solid',
        borderColor: '#cbd5e1'
      },
      // Right block text continued
      {
        id: 'cv-el-8',
        type: 'markdown',
        pageId,
        x: 480,
        y: 400,
        width: 274,
        height: 660,
        rotation: 0,
        opacity: 1,
        locked: false,
        visible: true,
        text: `上式は、粘性減衰（右辺）を伴う強非線形媒質中のシミュレーションモデル。

---

### 代表的論文
* **Y. Yamada**, et al., "Symplectic Neural Networks for Waves", *J. Comp. Phys.*, 2024.
* **Y. Yamada**, "Physics-informed numerical integration", *Physica D*, 2022.
* **Y. Yamada** & S. Sato, "High-order schemes for KdV equations", *SIAM J. Sci. Comput.*, 2019.

---

### 特記スキル
- **言語**: 日本語 (母国語), 英語 (流暢)
- **数値解析**: C++, Python, Julia, Fortran
- **環境**: CUDA, HPC Cluster, Docker`,
        fontFamily: 'sans-serif',
        fontSize: 12,
        lineHeight: 1.4,
        color: '#334155'
      }
    ]
  },
  {
    name: 'クリエイティブ イベント・フライヤー',
    description: '幾何学的なシェイプ、大胆なフォント配置、オーバーレイ効果を施した華やかなチラシ・ポスター。',
    preset: 'A4',
    isLandscape: false,
    pages: [
      { id: 'flyer-page-1', name: 'フライヤー表面', backgroundColor: '#faf5ff' }
    ],
    elements: (pageId: string) => [
      // Top left design circle
      {
        id: 'fl-el-1',
        type: 'shape',
        pageId,
        x: -50,
        y: -50,
        width: 250,
        height: 250,
        rotation: 0,
        opacity: 0.6,
        locked: false,
        visible: true,
        shapeType: 'circle',
        fillColor: '#c084fc' // Light purple
      },
      // Big background rectangle block (right)
      {
        id: 'fl-el-2',
        type: 'shape',
        pageId,
        x: 400,
        y: 150,
        width: 450,
        height: 700,
        rotation: 12,
        opacity: 0.15,
        locked: false,
        visible: true,
        shapeType: 'rectangle',
        fillColor: '#818cf8',
        borderRadius: 24
      },
      // Decorative stars
      {
        id: 'fl-el-3',
        type: 'shape',
        pageId,
        x: 650,
        y: 80,
        width: 60,
        height: 60,
        rotation: 15,
        opacity: 0.8,
        locked: false,
        visible: true,
        shapeType: 'star',
        fillColor: '#fbbf24'
      },
      // Subtitle
      {
        id: 'fl-el-4',
        type: 'text',
        pageId,
        x: 60,
        y: 120,
        width: 500,
        height: 30,
        rotation: 0,
        opacity: 1,
        locked: false,
        visible: true,
        text: 'CREATIVE WORKSHOP 2026',
        fontFamily: 'sans-serif',
        fontSize: 14,
        fontWeight: 'bold',
        color: '#7c3aed',
        letterSpacing: 2
      },
      // Giant Title text (DTP display)
      {
        id: 'fl-el-5',
        type: 'text',
        pageId,
        x: 60,
        y: 150,
        width: 680,
        height: 160,
        rotation: -2,
        opacity: 1,
        locked: false,
        visible: true,
        text: 'DESIGN FOR\nFUTURE MEDIA',
        fontFamily: 'sans-serif',
        fontSize: 54,
        fontWeight: 'black',
        color: '#1e1b4b',
        lineHeight: 1.1,
        letterSpacing: -1
      },
      // Decorative horizontal line
      {
        id: 'fl-el-6',
        type: 'shape',
        pageId,
        x: 60,
        y: 330,
        width: 250,
        height: 8,
        rotation: 0,
        opacity: 1,
        locked: false,
        visible: true,
        shapeType: 'rectangle',
        fillColor: '#3b82f6',
        borderRadius: 4
      },
      // Markdown Description
      {
        id: 'fl-el-7',
        type: 'markdown',
        pageId,
        x: 60,
        y: 370,
        width: 380,
        height: 380,
        rotation: 0,
        opacity: 1,
        locked: false,
        visible: true,
        text: `## 未知の表現領域を開拓する

Web技術の進化とデザイン手法の融合が生み出す、新しいDesktop Publishing (DTP) とデジタルアートの融合。このワークショップでは、最先端の組版技術、ジェネレーティブデザイン、そしてインタラクティブメディアを網羅します。

### 開催概要
- **日時**: 2026年9月15日 (火) 13:00 - 18:00
- **場所**: 渋谷クリエイティブHub & オンライン配信
- **参加費**: 無料（事前登録制）

### タイムテーブル
1. **13:00-14:30**: 現代のタイポグラフィとグリッドシステム
2. **14:45-16:15**: HTML/CSS & LaTeXによる高度組版
3. **16:30-18:00**: 実践ワークショップ & 作品発表
`,
        fontFamily: 'sans-serif',
        fontSize: 14,
        lineHeight: 1.6,
        color: '#312e81'
      },
      // Custom HTML layout block on the right (beautiful dynamic callout)
      {
        id: 'fl-el-8',
        type: 'html',
        pageId,
        x: 470,
        y: 370,
        width: 260,
        height: 320,
        rotation: 3,
        opacity: 1,
        locked: false,
        visible: true,
        text: `<div style="font-family: 'Space Grotesk', sans-serif; background: linear-gradient(135deg, #6366f1, #a855f7); color: white; padding: 24px; border-radius: 16px; box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.1); height: 100%; box-sizing: border-box;">
  <span style="background: rgba(255,255,255,0.2); font-size: 11px; padding: 4px 10px; border-radius: 20px; font-weight: bold; text-transform: uppercase; letter-spacing: 1px;">Special Guest</span>
  <h4 style="font-size: 22px; font-weight: 800; margin-top: 15px; margin-bottom: 5px; line-height: 1.2;">Dr. Alan Turing</h4>
  <p style="font-size: 12px; opacity: 0.9; margin: 0; line-height: 1.5;">数理空間のモデリングとデザイン幾何学の世界的パイオニア。</p>
  <div style="margin-top: 25px; border-top: 1px solid rgba(255,255,255,0.2); padding-top: 15px;">
    <div style="font-size: 10px; opacity: 0.8;">基調講演テーマ</div>
    <div style="font-size: 13px; font-weight: bold; margin-top: 3px;">「チューリング・パターンと生成芸術の接点」</div>
  </div>
</div>`,
        borderRadius: 16,
        boxShadow: 'lg'
      },
      // Large Call-to-action text
      {
        id: 'fl-el-9',
        type: 'text',
        pageId,
        x: 60,
        y: 830,
        width: 670,
        height: 80,
        rotation: 0,
        opacity: 1,
        locked: false,
        visible: true,
        text: 'お申し込みは公式サイトまたはQRコードから！ https://dtp-mediadesign.org',
        fontFamily: 'monospace',
        fontSize: 14,
        fontWeight: 'bold',
        color: '#4f46e5',
        backgroundColor: '#ffffff',
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: '#818cf8',
        borderRadius: 8,
        padding: 12,
        textAlign: 'center'
      }
    ]
  },
  {
    name: 'モダン ミニマル名刺',
    description: '両面使いできる、高級感あるディープスレート調のビジネスカード。',
    preset: 'BusinessCard',
    // This preset is wider than tall to begin with.
    isLandscape: false,
    pages: [
      { id: 'bc-page-1', name: '名刺（表面）', backgroundColor: '#0f172a' } // Dark background
    ],
    elements: (pageId: string) => [
      // Left border accent
      {
        id: 'bc-el-1',
        type: 'shape',
        pageId,
        x: 0,
        y: 0,
        width: 8,
        height: 208,
        rotation: 0,
        opacity: 1,
        locked: true,
        visible: true,
        shapeType: 'rectangle',
        fillColor: '#38bdf8' // Cyber blue
      },
      // Logo element (text & shape)
      {
        id: 'bc-el-2',
        type: 'shape',
        pageId,
        x: 35,
        y: 35,
        width: 32,
        height: 32,
        rotation: 45,
        opacity: 0.9,
        locked: false,
        visible: true,
        shapeType: 'rectangle',
        fillColor: '#38bdf8',
        borderRadius: 4
      },
      {
        id: 'bc-el-3',
        type: 'text',
        pageId,
        x: 80,
        y: 36,
        width: 200,
        height: 32,
        rotation: 0,
        opacity: 1,
        locked: false,
        visible: true,
        text: 'VERTEX ARCHITECTS',
        fontFamily: 'sans-serif',
        fontSize: 14,
        fontWeight: 'bold',
        color: '#f8fafc',
        letterSpacing: 2
      },
      // Name
      {
        id: 'bc-el-4',
        type: 'text',
        pageId,
        x: 35,
        y: 95,
        width: 260,
        height: 35,
        rotation: 0,
        opacity: 1,
        locked: false,
        visible: true,
        text: '一ノ瀬 陸 / Riku Ichinose',
        fontFamily: 'sans-serif',
        fontSize: 16,
        fontWeight: 'bold',
        color: '#f1f5f9'
      },
      // Title
      {
        id: 'bc-el-5',
        type: 'text',
        pageId,
        x: 35,
        y: 120,
        width: 260,
        height: 20,
        rotation: 0,
        opacity: 1,
        locked: false,
        visible: true,
        text: 'チーフ・インタラクション・デザイナー',
        fontFamily: 'sans-serif',
        fontSize: 10,
        fontWeight: 'normal',
        color: '#94a3b8'
      },
      // Dividing line
      {
        id: 'bc-el-6',
        type: 'shape',
        pageId,
        x: 35,
        y: 145,
        width: 270,
        height: 1,
        rotation: 0,
        opacity: 0.5,
        locked: true,
        visible: true,
        shapeType: 'line',
        fillColor: '#475569'
      },
      // Contact details (HTML layout for micro text)
      {
        id: 'bc-el-7',
        type: 'html',
        pageId,
        x: 35,
        y: 153,
        width: 274,
        height: 45,
        rotation: 0,
        opacity: 1,
        locked: false,
        visible: true,
        text: `<table style="width: 100%; border-collapse: collapse; font-family: monospace; font-size: 8px; color: #94a3b8; line-height: 1.3;">
  <tr>
    <td style="width: 50%;"><strong>Web:</strong> vertex-design.io</td>
    <td style="text-align: right;"><strong>TEL:</strong> 090-9876-5432</td>
  </tr>
  <tr>
    <td><strong>Mail:</strong> r.ichinose@vertex.io</td>
    <td style="text-align: right;"><strong>Addr:</strong> 港区南青山5-12-3</td>
  </tr>
</table>`,
        backgroundColor: 'transparent'
      }
    ]
  },
  {
    name: 'お洒落カフェのメニュー表',
    description: '段組みと点線を組み合わせた、エレガントで美味しそうなカフェ・レストラン用メニュー。',
    preset: 'Letter',
    isLandscape: false,
    pages: [
      { id: 'menu-page-1', name: 'ドリンク＆デザートメニュー', backgroundColor: '#fffdf9' }
    ],
    elements: (pageId: string) => [
      // Top Border Decorative Line
      {
        id: 'menu-el-1',
        type: 'shape',
        pageId,
        x: 50,
        y: 50,
        width: 716,
        height: 4,
        rotation: 0,
        opacity: 1,
        locked: true,
        visible: true,
        shapeType: 'rectangle',
        fillColor: '#854d0e' // Gold brown
      },
      // Title
      {
        id: 'menu-el-2',
        type: 'text',
        pageId,
        x: 50,
        y: 80,
        width: 716,
        height: 60,
        rotation: 0,
        opacity: 1,
        locked: false,
        visible: true,
        text: 'CAFÉ DE L\'ÉTOILE',
        fontFamily: '"Yu Mincho", "YuMincho", serif',
        fontSize: 28,
        fontWeight: 'bold',
        color: '#451a03',
        textAlign: 'center',
        letterSpacing: 4
      },
      // Subtitle
      {
        id: 'menu-el-3',
        type: 'text',
        pageId,
        x: 50,
        y: 130,
        width: 716,
        height: 25,
        rotation: 0,
        opacity: 1,
        locked: false,
        visible: true,
        text: '― DRINK & DESSERT MENU ―',
        fontFamily: 'sans-serif',
        fontSize: 12,
        fontWeight: 'normal',
        color: '#854d0e',
        textAlign: 'center',
        letterSpacing: 2
      },
      // Menu Items (2 Column layout using the newly implemented columnCount)
      {
        id: 'menu-el-4',
        type: 'markdown',
        pageId,
        x: 60,
        y: 190,
        width: 696,
        height: 700,
        rotation: 0,
        opacity: 1,
        locked: false,
        visible: true,
        columnCount: 2,
        text: `### ☕ COFFEE & TEA
* **本日のブレンドコーヒー** ...... ¥550
  *エチオピア産とコロンビア産の深煎り豆を独自ブレンド。*
* **オーガニック・カフェラテ** ... ¥620
  *濃厚なエスプレッソとクリーミーな有機スチームミルク。*
* **自家製キャラメルマキアート** . ¥680
  *手作り焦がしキャラメルソースのほろ苦い甘さ。*
* **クラシック・アールグレイ** ... ¥580
  *ベルガモット香る高級茶葉を使用した極上の紅茶。*
* **宇治抹茶ラテ (白玉付き)** ...... ¥650
  *京都の厳選抹茶を使用。和風の優しい味わい。*

---

### 🍰 HOUSE DESSERTS
* **焦がしキャラメルチーズケーキ** .. ¥680
  *表面をパリッとキャラメリゼした極上ベイクドケーキ。*
* **濃厚ショコラクラシック** ...... ¥650
  *クーベルチュールチョコレートを贅沢に使った逸品。*
* **宇治抹茶の極みパフェ** ......... ¥850
  *自家製抹茶ゼリー、白玉、十勝あずきをあしらった豪華版。*
* **季節のフルーツタルト** ......... ¥780
  *旬の瑞々しい果物をサクサクのパイ生地に乗せて。*
* **クラシックフレンチトースト** ... ¥800
  *卵液に一晩じっくり漬け込み、バターで外カリ中フワに。*
`,
        fontFamily: '"Yu Mincho", "YuMincho", serif',
        fontSize: 14,
        lineHeight: 1.8,
        color: '#451a03'
      },
      // Bottom Decorative Border
      {
        id: 'menu-el-5',
        type: 'shape',
        pageId,
        x: 50,
        y: 930,
        width: 716,
        height: 2,
        rotation: 0,
        opacity: 1,
        locked: true,
        visible: true,
        shapeType: 'rectangle',
        fillColor: '#854d0e'
      },
      {
        id: 'menu-el-6',
        type: 'text',
        pageId,
        x: 50,
        y: 950,
        width: 716,
        height: 30,
        rotation: 0,
        opacity: 1,
        locked: true,
        visible: true,
        text: '※ 表示価格は全て税込みです。アレルギー情報についてはスタッフまでお尋ねください。',
        fontFamily: '"Yu Gothic", "YuGothic", sans-serif',
        fontSize: 10,
        color: '#713f12',
        textAlign: 'center'
      }
    ]
  },
  {
    name: '学会・技術展示ポスター',
    description: '3段組みレイアウト、数式ブロック、Mermaidによる構成図が統合された、見栄えの良い研究用A4横ポスター。',
    preset: 'A4',
    isLandscape: true,
    pages: [
      { id: 'poster-page-1', name: 'ポスター発表スライド', backgroundColor: '#fcfcfd' }
    ],
    elements: (pageId: string) => [
      // Top header banner shape
      {
        id: 'pos-el-1',
        type: 'shape',
        pageId,
        x: 30,
        y: 30,
        width: 1063,
        height: 120,
        rotation: 0,
        opacity: 1,
        locked: true,
        visible: true,
        shapeType: 'rectangle',
        fillColor: '#0f172a',
        borderRadius: 8
      },
      // Title inside banner
      {
        id: 'pos-el-2',
        type: 'text',
        pageId,
        x: 50,
        y: 45,
        width: 1023,
        height: 50,
        rotation: 0,
        opacity: 1,
        locked: true,
        visible: true,
        text: '物理駆動型ニューラルネットワークを用いた流体解析シミュレーション',
        fontFamily: '"Yu Gothic", "YuGothic", sans-serif',
        fontSize: 24,
        fontWeight: 'bold',
        color: '#f8fafc',
        textAlign: 'center'
      },
      // Authors inside banner
      {
        id: 'pos-el-3',
        type: 'text',
        pageId,
        x: 50,
        y: 95,
        width: 1023,
        height: 30,
        rotation: 0,
        opacity: 1,
        locked: true,
        visible: true,
        text: '〇〇大学 大学院情報理工学研究科　計算物理研究室 (発表者: 山田 太郎)',
        fontFamily: '"Yu Gothic", "YuGothic", sans-serif',
        fontSize: 12,
        color: '#94a3b8',
        textAlign: 'center'
      },
      // Column 1: Abstract & Basic Equations (LaTeX)
      {
        id: 'pos-el-4',
        type: 'markdown',
        pageId,
        x: 30,
        y: 170,
        width: 330,
        height: 580,
        rotation: 0,
        opacity: 1,
        locked: false,
        visible: true,
        text: `### 1. 研究の背景と目的
流体力学シミュレーション（CFD）は計算負荷が非常に高く、リアルタイム解析が困難でした。本研究では、流体物理の基本法則（Navier-Stokes方程式）を損失関数に組み込むことで、少ないデータ数でも高精度に推論可能な **PINNs (Physics-Informed Neural Networks)** スキームを提案します。

---

### 2. 支配方程式
非圧縮性粘性流体の支配方程式は、以下の連続の式およびナビエ・ストークス方程式で記述されます。`,
        fontFamily: '"Yu Gothic", "YuGothic", sans-serif',
        fontSize: 12,
        lineHeight: 1.5,
        color: '#1e293b'
      },
      {
        id: 'pos-el-5',
        type: 'latex',
        pageId,
        x: 30,
        y: 430,
        width: 330,
        height: 90,
        rotation: 0,
        opacity: 1,
        locked: false,
        visible: true,
        text: `\\frac{\\partial \\mathbf{u}}{\\partial t} + (\\mathbf{u} \\cdot \\nabla)\\mathbf{u} = -\\frac{1}{\\rho}\\nabla p + \\nu \\Delta \\mathbf{u}`,
        backgroundColor: '#f8fafc',
        borderWidth: 1,
        borderStyle: 'solid',
        borderColor: '#cbd5e1',
        borderRadius: 6
      },
      // Column 2: System Architecture (Mermaid)
      {
        id: 'pos-el-6',
        type: 'markdown',
        pageId,
        x: 390,
        y: 170,
        width: 340,
        height: 120,
        rotation: 0,
        opacity: 1,
        locked: false,
        visible: true,
        text: `### 3. ニューラルネットワーク構造
本手法では、時間座標 $t$ および空間座標 $(x, y, z)$ を入力として受け取り、流速ベクトル $\\mathbf{u}$ および圧力 $p$ を推論するNNを構築します。`,
        fontFamily: '"Yu Gothic", "YuGothic", sans-serif',
        fontSize: 12,
        lineHeight: 1.5,
        color: '#1e293b'
      },
      {
        id: 'pos-el-7',
        type: 'mermaid',
        pageId,
        x: 390,
        y: 290,
        width: 340,
        height: 230,
        rotation: 0,
        opacity: 1,
        locked: false,
        visible: true,
        text: `graph TD
  Coord[座標 x, y, z, t] --> Input[入力層]
  Input --> Hidden[隠れ層 MLP]
  Hidden --> Output[流速 u, v, w & 圧力 p]
  Output --> PhysicsLoss{流体物理誤差損失}
  PhysicsLoss -->|勾配計算| Backprop[誤差逆伝播]
  Backprop --> WeightUpdate[重み更新]`,
        backgroundColor: 'transparent'
      },
      // Column 3: Results & Conclusions
      {
        id: 'pos-el-8',
        type: 'markdown',
        pageId,
        x: 760,
        y: 170,
        width: 333,
        height: 580,
        rotation: 0,
        opacity: 1,
        locked: false,
        visible: true,
        text: `### 4. 解析結果と性能評価
二次元カルマン渦列のシミュレーションにおいて、従来手法（有限体積法）と比較して**最大98%の推論高速化**を達成しました。

| 手法 | 精度 (MSE) | 計算時間 |
| :--- | :---: | :---: |
| 従来CFD | 基確解 | 35分 |
| 提案PINN | $1.2 \\times 10^{-4}$ | **0.4秒** |

---

### 5. まとめと展望
物理損失を最適化に組み込むことで、超高速かつ高精度な流体力学の代理モデルが構築できることを実証しました。今後は三次元乱流モデルや境界条件の動的学習に対応する予定です。`,
        fontFamily: '"Yu Gothic", "YuGothic", sans-serif',
        fontSize: 12,
        lineHeight: 1.5,
        color: '#1e293b'
      }
    ]
  },
  {
    name: 'スクエア ZINE / フォトエッセイ',
    description: '正方形（1:1）レイアウトを活かした、ビジュアル重視のモダンなミニ小冊子テンプレート。',
    preset: 'Square',
    isLandscape: false,
    pages: [
      { id: 'zine-page-1', name: 'ZINE表紙', backgroundColor: '#1e293b' },
      { id: 'zine-page-2', name: 'ZINE本文見開き', backgroundColor: '#fcf8f2' }
    ],
    elements: (pageId: string) => {
      if (pageId === 'zine-page-1') {
        return [
          // Cover main title
          {
            id: 'zine-c-1',
            type: 'text',
            pageId,
            x: 50,
            y: 150,
            width: 656,
            height: 120,
            rotation: 0,
            opacity: 1,
            locked: false,
            visible: true,
            text: 'TOKYO SILENT\nSTREETS',
            fontFamily: 'display',
            fontSize: 48,
            fontWeight: 'black',
            color: '#f8fafc',
            textAlign: 'center',
            letterSpacing: 2,
            lineHeight: 1.2
          },
          // Divider
          {
            id: 'zine-c-2',
            type: 'shape',
            pageId,
            x: 280,
            y: 300,
            width: 200,
            height: 2,
            rotation: 0,
            opacity: 1,
            locked: true,
            visible: true,
            shapeType: 'rectangle',
            fillColor: '#38bdf8'
          },
          // Subtitle / issue info
          {
            id: 'zine-c-3',
            type: 'text',
            pageId,
            x: 50,
            y: 330,
            width: 656,
            height: 40,
            rotation: 0,
            opacity: 1,
            locked: false,
            visible: true,
            text: 'ISSUE 01 / A PHOTOGRAPHY ZINE',
            fontFamily: 'monospace',
            fontSize: 13,
            color: '#94a3b8',
            textAlign: 'center',
            letterSpacing: 1
          },
          // Geometric decoration
          {
            id: 'zine-c-4',
            type: 'shape',
            pageId,
            x: 328,
            y: 430,
            width: 100,
            height: 100,
            rotation: 45,
            opacity: 0.15,
            locked: true,
            visible: true,
            shapeType: 'rectangle',
            fillColor: '#ffffff',
            borderRadius: 16
          }
        ];
      } else {
        // Page 2 contents
        return [
          // Zine article column left
          {
            id: 'zine-p-1',
            type: 'markdown',
            pageId,
            x: 50,
            y: 80,
            width: 320,
            height: 600,
            rotation: 0,
            opacity: 1,
            locked: false,
            visible: true,
            text: `## 静寂の中にある光
誰もいない真夜中の渋谷スクランブル交差点、雨上がりの薄暗いアスファルトに反射するネオンの残響。
都市が眠りにつく数時間だけ、そこには普段見ることのない「空白 of 表情」が現れる。

レンズを通して切り取るのは、喧騒の裏側にある孤独と美しさ。`,
            fontFamily: '"Yu Mincho", "YuMincho", serif',
            fontSize: 13,
            lineHeight: 1.8,
            color: '#1e293b'
          },
          // Zine right photo card
          {
            id: 'zine-p-2',
            type: 'html',
            pageId,
            x: 410,
            y: 80,
            width: 300,
            height: 380,
            rotation: -1,
            opacity: 1,
            locked: false,
            visible: true,
            text: `<div style="width: 100%; height: 100%; background: #0f172a; border-radius: 8px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1); display: flex; flex-direction: column; justify-content: center; align-items: center; color: #475569; font-family: sans-serif; font-size: 11px;">
  <span style="font-size: 24px; margin-bottom: 8px;">📷</span>
  <span>[ここにお気に入りの写真をドラッグ＆ドロップ]</span>
  <span style="font-size: 9px; opacity: 0.6; margin-top: 5px;">Shibuya, Tokyo - 3:15 AM</span>
</div>`,
            borderRadius: 8
          },
          // Page Number footer (using auto page number variables)
          {
            id: 'zine-p-3',
            type: 'text',
            pageId,
            x: 50,
            y: 700,
            width: 656,
            height: 30,
            rotation: 0,
            opacity: 1,
            locked: true,
            visible: true,
            text: 'TOKYO SILENT STREETS  |  {{page}} / {{pages}}',
            fontFamily: 'monospace',
            fontSize: 10,
            color: '#94a3b8',
            textAlign: 'center'
          }
        ];
      }
    }
  },
  {
    name: 'マスター機能付・企画提案書',
    description: '共通マスターページによるヘッダー・フッター自動適用、{{page}}による自動ノンブルが適用された2ページのビジネス資料テンプレート。',
    preset: 'A4',
    isLandscape: false,
    pages: [
      { id: 'biz-master', name: '【マスター】A4資料デザイン共通枠', backgroundColor: '#ffffff', isMaster: true },
      { id: 'biz-page-1', name: '1. 企画のコンセプト提案', backgroundColor: '#ffffff', isMaster: false },
      { id: 'biz-page-2', name: '2. 予算プラン・スケジュール', backgroundColor: '#ffffff', isMaster: false }
    ],
    elements: (pageId: string) => {
      // 1. MASTER PAGE ELEMENTS (these auto-render behind other pages and are locked)
      if (pageId === 'biz-master') {
        return [
          // Header Accent Line (Master)
          {
            id: 'bm-accent-line',
            type: 'shape',
            pageId,
            x: 40,
            y: 40,
            width: 714,
            height: 4,
            rotation: 0,
            opacity: 1,
            locked: true,
            visible: true,
            shapeType: 'rectangle',
            fillColor: '#4f46e5' // Indigo
          },
          // Header Title text (Master)
          {
            id: 'bm-header-title',
            type: 'text',
            pageId,
            x: 40,
            y: 50,
            width: 500,
            height: 25,
            rotation: 0,
            opacity: 1,
            locked: true,
            visible: true,
            text: 'VERTEX PROJECT PROPOSAL 2026',
            fontFamily: 'sans-serif',
            fontSize: 10,
            fontWeight: 'bold',
            color: '#6366f1',
            textAlign: 'left',
            letterSpacing: 1
          },
          // Page Number footer (Master)
          {
            id: 'bm-footer-nombre',
            type: 'text',
            pageId,
            x: 40,
            y: 1070,
            width: 714,
            height: 25,
            rotation: 0,
            opacity: 1,
            locked: true,
            visible: true,
            text: 'Page {{page}} of {{pages}}',
            fontFamily: 'monospace',
            fontSize: 10,
            color: '#94a3b8',
            textAlign: 'right'
          },
          // Confidential watermark text (Master)
          {
            id: 'bm-footer-confidential',
            type: 'text',
            pageId,
            x: 40,
            y: 1070,
            width: 500,
            height: 25,
            rotation: 0,
            opacity: 1,
            locked: true,
            visible: true,
            text: '社外秘 (CONFIDENTIAL) - VERTEX INC.',
            fontFamily: 'sans-serif',
            fontSize: 9,
            fontWeight: 'medium',
            color: '#cbd5e1',
            textAlign: 'left'
          }
        ];
      }
      
      // 2. PAGE 1 SPECIFIC ELEMENTS (Concept Page)
      if (pageId === 'biz-page-1') {
        return [
          // Section Title
          {
            id: 'bp1-title',
            type: 'text',
            pageId,
            x: 40,
            y: 100,
            width: 714,
            height: 45,
            rotation: 0,
            opacity: 1,
            locked: false,
            visible: true,
            text: '新しい体験プラットフォーム「VERTEX」の概要',
            fontFamily: '"Yu Gothic", "YuGothic", sans-serif',
            fontSize: 22,
            fontWeight: 'bold',
            color: '#1e293b'
          },
          // Two column text description
          {
            id: 'bp1-body',
            type: 'markdown',
            pageId,
            x: 40,
            y: 165,
            width: 714,
            height: 600,
            rotation: 0,
            opacity: 1,
            locked: false,
            visible: true,
            columnCount: 2,
            text: `### 🎯 プラットフォームコンセプト
本事業「VERTEX（バーテックス）」は、クリエイターと技術者を繋ぐ、全く新しいコ・クリエーションプラットフォームです。DTPライクなビジュアル編集環境とコード実行エンジンを内包し、誰もがアイデアを物理的なプロダクトへ即座に昇華できる環境を構築します。

### 🚀 主要な提供価値
1. **即時レンダリングエンジン**
   * HTML/CSS、LaTeX、Mermaid等の要素をベクター形式で極限までクリアに出力・PDF化。
2. **完全オフライン互換**
   * デスクトップ環境でセキュリティを確保したまま安全にデータを編集。
3. **マスター構造による一貫性**
   * ヘッダーやノンブル（ページ番号）を一貫して自動制御。

### 📊 想定されるターゲット市場
* 独自パブリッシング（ZINE、研究資料）を行う教育機関・研究室。
* 社内向けフライヤーや簡易カルテ、報告書を作成するローカルビジネス。
* 高度な組版による学術発表資料作成を行う学生・技術者。
`,
            fontFamily: '"Yu Gothic", "YuGothic", sans-serif',
            fontSize: 13,
            lineHeight: 1.6,
            color: '#334155'
          },
          // Nice visually decorated feature highlight box (HTML callout)
          {
            id: 'bp1-callout',
            type: 'html',
            pageId,
            x: 40,
            y: 800,
            width: 714,
            height: 200,
            rotation: 0,
            opacity: 1,
            locked: false,
            visible: true,
            text: `<div style="font-family: sans-serif; background: #e0e7ff; border-left: 6px solid #4f46e5; padding: 20px; border-radius: 8px;">
  <h4 style="margin: 0 0 8px 0; color: #4338ca; font-size: 16px; font-weight: bold;">💡 プロジェクト検討メンバーへのメモ</h4>
  <p style="margin: 0; color: #3730a3; font-size: 13px; line-height: 1.5;">
    このドキュメントの上部ヘッダー（紫線とタイトル）および下部のページ数表示「Page 1 of 2」は、<strong>共通マスターページ</strong>によって描画されています。<br/>
    マスターページ要素は、この通常ページ上では選択したり誤って消去したりできない仕様（ロック状態）になっています。
  </p>
</div>`,
            borderRadius: 8,
            boxShadow: 'md'
          }
        ];
      }

      // 3. PAGE 2 SPECIFIC ELEMENTS (Schedule & Budget Page)
      if (pageId === 'biz-page-2') {
        return [
          // Section Title
          {
            id: 'bp2-title',
            type: 'text',
            pageId,
            x: 40,
            y: 100,
            width: 714,
            height: 45,
            rotation: 0,
            opacity: 1,
            locked: false,
            visible: true,
            text: '開発ロードマップと必要予算プラン',
            fontFamily: '"Yu Gothic", "YuGothic", sans-serif',
            fontSize: 22,
            fontWeight: 'bold',
            color: '#1e293b'
          },
          // Text and Mermaid Schedule diagram
          {
            id: 'bp2-body-top',
            type: 'markdown',
            pageId,
            x: 40,
            y: 165,
            width: 714,
            height: 120,
            rotation: 0,
            opacity: 1,
            locked: false,
            visible: true,
            text: `### 📅 実装スケジュール
開発は全3フェーズに分けて順次進められます。フェーズ1にてコアエディタの検証、フェーズ2にてローカル同期と高度な組版エンジン（段組み・回り込み）、フェーズ3にて本格運用サービスを開始します。`,
            fontFamily: '"Yu Gothic", "YuGothic", sans-serif',
            fontSize: 13,
            lineHeight: 1.6,
            color: '#334155'
          },
          {
            id: 'bp2-gantt',
            type: 'mermaid',
            pageId,
            x: 40,
            y: 290,
            width: 714,
            height: 250,
            rotation: 0,
            opacity: 1,
            locked: false,
            visible: true,
            text: `gantt
  title VERTEX 開発ロードマップ 2026
  dateFormat YYYY-MM-DD
  section コア設計
    プロトタイプ開発 :active, c1, 2026-01-01, 30d
    UIフィードバック検証 :after c1, 20d
  section 高度機能
    段組み・回り込みエンジンの開発 :crit, c2, 2026-02-15, 40d
    マスターページ機能テスト :after c2, 15d
  section リリース
    オープンベータ公開 :c3, 2026-04-15, 30d`,
            backgroundColor: 'transparent'
          },
          // Budget detail list
          {
            id: 'bp2-body-bottom',
            type: 'markdown',
            pageId,
            x: 40,
            y: 560,
            width: 714,
            height: 460,
            rotation: 0,
            opacity: 1,
            locked: false,
            visible: true,
            text: `---

### 💰 初期開発予算案

* **システム基盤・UI構築費**: ¥1,200,000
  * エディタ基盤の最適化、Undo/Redo、スマート吸着、日本語フォントインフラの構築。
* **高度レンダリング研究開発費**: ¥800,000
  * 交差検知型テキスト回り込みアルゴリズムおよびPDF出力エンジンの研究。
* **合計初期費用**: **¥2,000,000 (税別)**`,
            fontFamily: '"Yu Gothic", "YuGothic", sans-serif',
            fontSize: 13,
            lineHeight: 1.6,
            color: '#334155'
          }
        ];
      }

      return [];
    }
  }
];
