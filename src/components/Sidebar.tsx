import React, { useMemo, useState } from 'react';
import { 
  Plus, 
  Type, 
  FileText, 
  Sigma, 
  Code, 
  Image, 
  Hexagon,
  Copy,
  Trash2,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  ChevronUp,
  ChevronDown,
  ChevronsUp,
  ChevronsDown,
  LayoutTemplate,
  Layers as LayersIcon,
  Files,
  Workflow,
  Save,
  Star,
  FileCode2
} from 'lucide-react';
import { ElementType, ShapeType, DTPElement, Page } from '../types';
import { TEMPLATES } from '../utils/templates';
import { getThreads } from '../utils/threads';
import { UserTemplate } from '../utils/projectStorage';

interface SidebarProps {
  activePageId: string;
  setActivePageId: (id: string) => void;
  pages: Page[];
  elements: DTPElement[];
  selectedElementIds: string[];
  setSelectedElementIds: (ids: string[]) => void;
  onAddElement: (type: ElementType, options?: { shapeType?: ShapeType }) => void;
  onLoadTemplate: (templateName: string) => void;
  userTemplates?: UserTemplate[];
  onSaveAsUserTemplate?: (name: string) => void;
  onLoadUserTemplate?: (id: string) => void;
  onDeleteUserTemplate?: (id: string) => void;
  onAddPage: () => void;
  onDeletePage: (pageId: string) => void;
  onDuplicatePage: (pageId: string) => void;
  onMovePage: (pageId: string, direction: 'up' | 'down') => void;
  onToggleLock: (elementId: string) => void;
  onToggleVisibility: (elementId: string) => void;
  onDeleteElements: (elementIds: string[]) => void;
  onReorderElement: (elementId: string, direction: 'up' | 'down' | 'top' | 'bottom') => void;
  onAddMasterPage?: () => void;
  width?: number;
}

type TabType = 'add' | 'layers' | 'templates';

export const Sidebar: React.FC<SidebarProps> = ({
  activePageId,
  setActivePageId,
  pages,
  elements,
  selectedElementIds,
  setSelectedElementIds,
  onAddElement,
  onLoadTemplate,
  userTemplates = [],
  onSaveAsUserTemplate,
  onLoadUserTemplate,
  onDeleteUserTemplate,
  onAddPage,
  onDeletePage,
  onDuplicatePage,
  onMovePage,
  onToggleLock,
  onToggleVisibility,
  onDeleteElements,
  onReorderElement,
  onAddMasterPage,
  width,
}) => {
  const [activeTab, setActiveTab] = useState<TabType>('add');
  const [shapeMenuOpen, setShapeMenuOpen] = useState(false);

  // Filter elements to show only those belonging to the active page
  const pageElements = elements
    .filter(el => el.pageId === activePageId)
    // Ordered bottom-to-top in display, but in layers we list them top-to-bottom for intuitive user understanding
    .reverse();

  const getElementIcon = (type: ElementType, shapeType?: ShapeType) => {
    switch (type) {
      case 'text': return <Type size={14} className="text-amber-400" />;
      case 'markdown': return <FileText size={14} className="text-emerald-400" />;
      case 'latex': return <Sigma size={14} className="text-sky-400" />;
      case 'typst': return <FileCode2 size={14} className="text-cyan-400" />;
      case 'html': return <Code size={14} className="text-pink-400" />;
      case 'image': return <Image size={14} className="text-blue-400" />;
      case 'shape':
        return <Hexagon size={14} className="text-purple-400" />;
      case 'mermaid': return <Workflow size={14} className="text-indigo-400" />;
      default: return <Type size={14} />;
    }
  };

  const threadPlaces = useMemo(
    () => new Map(getThreads(elements).flatMap((t) => t.map((el, i) => [el.id, i] as const))),
    [elements],
  );

  const getElementLabel = (el: DTPElement) => {
    const place = threadPlaces.get(el.id);
    if (place) return `連結した枠 (${place + 1}番目)`;
    if (el.text && el.text.trim()) {
      const stripped = el.text.replace(/<[^>]*>/g, '').trim();
      const previewText = stripped.length > 18 ? stripped.substring(0, 18) + '...' : stripped;
      return el.type === 'mermaid' ? `Mermaid (${previewText})` : previewText;
    }
    switch (el.type) {
      case 'text': return 'テキストブロック';
      case 'markdown': return 'Markdownブロック';
      case 'latex': return 'LaTeX数式';
      case 'typst': return 'Typst組版';
      case 'html': return 'カスタムHTML';
      case 'image': return '画像';
      case 'shape': return `図形 (${el.shapeType})`;
      case 'mermaid': return 'Mermaid図・チャート';
      default: return '要素';
    }
  };

  const shapes: { type: ShapeType; label: string; desc: string }[] = [
    { type: 'rectangle', label: '長方形 (Rectangle)', desc: '枠線や背景ブロックに' },
    { type: 'circle', label: '円 (Circle)', desc: 'アバター、バッジ等に' },
    { type: 'triangle', label: '三角形 (Triangle)', desc: '矢印やアクセントに' },
    { type: 'line', label: '直線 (Line)', desc: 'セクション区切り等に' },
    { type: 'arrow', label: '矢印 (Arrow)', desc: 'フロー記述等に' },
    { type: 'star', label: '星 (Star)', desc: '評価・バッジ・アクセント等に' }
  ];

  return (
    <aside
      id="dtp-sidebar-left"
      style={{ width: width ?? 320 }}
      className="dtp-no-print shrink-0 bg-[#161616] border-r border-[#2A2A2A] flex flex-col h-full text-slate-300 select-none"
    >
      {/* Sidebar Tabs */}
      <div className="flex border-b border-[#2A2A2A] bg-[#0C0C0C]/40 p-1 gap-1">
        <button
          onClick={() => setActiveTab('add')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded transition cursor-pointer ${
            activeTab === 'add' 
              ? 'bg-[#2A2A2A] text-[#D4AF37] border border-[#333]' 
              : 'hover:bg-[#222]/40 text-slate-400 hover:text-slate-200'
          }`}
        >
          <Plus size={14} />
          <span>要素を追加</span>
        </button>
        <button
          onClick={() => setActiveTab('layers')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded transition cursor-pointer ${
            activeTab === 'layers' 
              ? 'bg-[#2A2A2A] text-[#D4AF37] border border-[#333]' 
              : 'hover:bg-[#222]/40 text-slate-400 hover:text-slate-200'
          }`}
        >
          <LayersIcon size={14} />
          <span>構成・レイヤー</span>
        </button>
        <button
          onClick={() => setActiveTab('templates')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded transition cursor-pointer ${
            activeTab === 'templates' 
              ? 'bg-[#2A2A2A] text-[#D4AF37] border border-[#333]' 
              : 'hover:bg-[#222]/40 text-slate-400 hover:text-slate-200'
          }`}
        >
          <LayoutTemplate size={14} />
          <span>テンプレート</span>
        </button>
      </div>

      {/* Tab Content Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        
        {/* TAB 1: ADD ELEMENTS */}
        {activeTab === 'add' && (
          <div className="space-y-4">
            <div className="border-b border-[#2A2A2A] pb-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#D4AF37] font-display">配置要素の選択</h3>
              <p className="text-[10px] text-slate-500 mt-0.5">キャンバスの中央に新規要素を配置します</p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {/* Text block */}
              <button
                onClick={() => onAddElement('text')}
                className="flex flex-col items-center justify-center gap-2 p-3 bg-[#222]/30 hover:bg-[#222]/80 border border-[#2A2A2A] hover:border-[#D4AF37]/50 rounded-lg group transition text-center cursor-pointer"
              >
                <div className="bg-[#D4AF37]/10 group-hover:bg-[#D4AF37]/20 text-[#D4AF37] p-2 rounded-md transition">
                  <Type size={18} />
                </div>
                <span className="text-xs font-medium text-slate-200">テキスト</span>
                <span className="text-[9px] text-slate-500">見出し・説明文等</span>
              </button>

              {/* Markdown block */}
              <button
                onClick={() => onAddElement('markdown')}
                className="flex flex-col items-center justify-center gap-2 p-3 bg-[#222]/30 hover:bg-[#222]/80 border border-[#2A2A2A] hover:border-[#D4AF37]/50 rounded-lg group transition text-center cursor-pointer"
              >
                <div className="bg-emerald-500/10 group-hover:bg-emerald-500/20 text-emerald-400 p-2 rounded-md transition">
                  <FileText size={18} />
                </div>
                <span className="text-xs font-medium text-slate-200">Markdown</span>
                <span className="text-[9px] text-slate-500">箇条書き・装飾文</span>
              </button>

              {/* LaTeX mathematical formula */}
              <button
                onClick={() => onAddElement('latex')}
                className="flex flex-col items-center justify-center gap-2 p-3 bg-[#222]/30 hover:bg-[#222]/80 border border-[#2A2A2A] hover:border-[#D4AF37]/50 rounded-lg group transition text-center cursor-pointer"
              >
                <div className="bg-sky-500/10 group-hover:bg-sky-500/20 text-sky-400 p-2 rounded-md transition">
                  <Sigma size={18} />
                </div>
                <span className="text-xs font-medium text-slate-200">LaTeX数式</span>
                <span className="text-[9px] text-slate-500">物理・数学の公式</span>
              </button>

              {/* Custom HTML element */}
              <button
                onClick={() => onAddElement('html')}
                className="flex flex-col items-center justify-center gap-2 p-3 bg-[#222]/30 hover:bg-[#222]/80 border border-[#2A2A2A] hover:border-[#D4AF37]/50 rounded-lg group transition text-center cursor-pointer"
              >
                <div className="bg-pink-500/10 group-hover:bg-pink-500/20 text-pink-400 p-2 rounded-md transition">
                  <Code size={18} />
                </div>
                <span className="text-xs font-medium text-slate-200">カスタムHTML</span>
                <span className="text-[9px] text-slate-500">自由な表・デザイン</span>
              </button>

              {/* Image Block */}
              <button
                onClick={() => onAddElement('image')}
                className="flex flex-col items-center justify-center gap-2 p-3 bg-[#222]/30 hover:bg-[#222]/80 border border-[#2A2A2A] hover:border-[#D4AF37]/50 rounded-lg group transition text-center col-span-2 cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="bg-blue-500/10 group-hover:bg-blue-500/20 text-blue-400 p-2 rounded-md transition">
                    <Image size={18} />
                  </div>
                  <div className="text-left">
                    <span className="text-xs font-semibold text-slate-200 block">画像 (Image Block)</span>
                    <span className="text-[9px] text-slate-500">外部URLまたはアップロード画像を追加</span>
                  </div>
                </div>
              </button>

              {/* Mermaid Diagram */}
              <button
                onClick={() => onAddElement('mermaid')}
                className="flex flex-col items-center justify-center gap-2 p-3 bg-[#222]/30 hover:bg-[#222]/80 border border-[#2A2A2A] hover:border-[#D4AF37]/50 rounded-lg group transition text-center col-span-2 cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="bg-indigo-500/10 group-hover:bg-indigo-500/20 text-indigo-400 p-2 rounded-md transition">
                    <Workflow size={18} />
                  </div>
                  <div className="text-left">
                    <span className="text-xs font-semibold text-slate-200 block">Mermaid図・チャート</span>
                    <span className="text-[9px] text-slate-500">フローチャート、シーケンス、ガント図等を瞬時に生成</span>
                  </div>
                </div>
              </button>

              {/* Typst Typesetting Block */}
              <button
                onClick={() => onAddElement('typst')}
                className="flex flex-col items-center justify-center gap-2 p-3 bg-[#222]/30 hover:bg-[#222]/80 border border-[#2A2A2A] hover:border-cyan-500/50 rounded-lg group transition text-center col-span-2 cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <div className="bg-cyan-500/10 group-hover:bg-cyan-500/20 text-cyan-400 p-2 rounded-md transition">
                    <FileCode2 size={18} />
                  </div>
                  <div className="text-left">
                    <span className="text-xs font-semibold text-slate-200 block">Typst 組版 (ベクターSVG)</span>
                    <span className="text-[9px] text-slate-500">高度な数式・表・段組を Rust 内蔵エンジンで高速組版</span>
                  </div>
                </div>
              </button>
            </div>

            {/* Shapes list */}
            <div className="pt-2">
              <button
                onClick={() => setShapeMenuOpen(!shapeMenuOpen)}
                className="w-full flex items-center justify-between p-2.5 bg-[#222] hover:bg-[#2A2A2A] border border-[#333] text-gray-200 rounded-lg text-xs font-bold transition cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <Hexagon size={15} className="text-purple-400" />
                  <span>シェイプを追加 (Shapes)</span>
                </div>
                <span>{shapeMenuOpen ? '▲' : '▼'}</span>
              </button>

              {shapeMenuOpen && (
                <div className="grid grid-cols-1 gap-1.5 mt-2 p-2 bg-[#0C0C0C]/50 rounded-lg border border-[#2A2A2A]">
                  {shapes.map((shape) => (
                    <button
                      key={shape.type}
                      onClick={() => {
                        onAddElement('shape', { shapeType: shape.type });
                        setShapeMenuOpen(false);
                      }}
                      className="flex items-center justify-between p-2 hover:bg-[#2A2A2A] rounded text-left transition cursor-pointer group"
                    >
                      <div>
                        <div className="text-xs font-semibold text-slate-200 group-hover:text-[#D4AF37]">{shape.label}</div>
                        <div className="text-[9px] text-slate-500">{shape.desc}</div>
                      </div>
                      <Plus size={12} className="text-slate-500 group-hover:text-slate-300" />
                    </button>
                  ))}
                </div>
              )}
            </div>
            
            {/* Design Tips */}
            <div className="bg-[#0C0C0C]/40 border border-[#2A2A2A] rounded-lg p-3 text-[11px] text-slate-500 leading-relaxed font-sans mt-4">
              <span className="font-semibold text-[#D4AF37] block mb-1">💡 DTPデザインのコツ</span>
              A4サイズの組版では、グリッドスナップをオンにして、見出しや画像の端を完璧に揃えることで高級感を演出できます。LaTeXやカスタムHTML要素は、拡大縮小しても劣化しないため、ベクターPDFの出力に最適です。
            </div>
          </div>
        )}

        {/* TAB 2: LAYERS & PAGES */}
        {activeTab === 'layers' && (
          <div className="space-y-4">
            {/* Pages Section */}
            <div>
              <div className="flex items-center justify-between border-b border-[#2A2A2A] pb-2 mb-2">
                <div className="flex items-center gap-1.5">
                  <Files size={13} className="text-[#D4AF37]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 font-display">ページ管理 ({pages.filter(p => !p.isMaster).length})</h3>
                </div>
                <button
                  onClick={onAddPage}
                  className="text-[10px] bg-[#D4AF37]/10 hover:bg-[#D4AF37]/20 text-[#D4AF37] px-2 py-0.5 rounded border border-[#D4AF37]/30 cursor-pointer transition font-bold"
                >
                  + 追加
                </button>
              </div>

              <div className="space-y-1 max-h-44 overflow-y-auto pr-1 bg-[#0C0C0C]/30 p-2 rounded border border-[#2A2A2A] mb-4">
                {pages.filter(p => !p.isMaster).map((page, index, normalPages) => (
                  <div
                    key={page.id}
                    onClick={() => setActivePageId(page.id)}
                    className={`flex items-center justify-between px-2 py-1.5 rounded cursor-pointer transition text-xs font-medium group ${
                      activePageId === page.id
                        ? 'bg-[#D4AF37]/10 border border-[#D4AF37]/40 text-white font-bold'
                        : 'hover:bg-[#2A2A2A]/50 border border-transparent text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-mono text-slate-600">P.{index + 1}</span>
                      <span className="truncate max-w-[130px]">{page.name}</span>
                    </div>

                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onMovePage(page.id, 'up');
                        }}
                        disabled={index === 0}
                        className="p-1 hover:bg-[#2A2A2A] hover:text-[#D4AF37] rounded text-slate-500 disabled:opacity-30 disabled:pointer-events-none"
                        title="ページを前へ移動"
                      >
                        <ChevronUp size={11} />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onMovePage(page.id, 'down');
                        }}
                        disabled={index === normalPages.length - 1}
                        className="p-1 hover:bg-[#2A2A2A] hover:text-[#D4AF37] rounded text-slate-500 disabled:opacity-30 disabled:pointer-events-none"
                        title="ページを後ろへ移動"
                      >
                        <ChevronDown size={11} />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onDuplicatePage(page.id);
                        }}
                        className="p-1 hover:bg-[#2A2A2A] hover:text-[#D4AF37] rounded text-slate-500"
                        title="ページを複製"
                      >
                        <Copy size={11} />
                      </button>
                      {pages.filter(p => !p.isMaster).length > 1 && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeletePage(page.id);
                          }}
                          className="p-1 hover:bg-rose-950/40 hover:text-rose-400 rounded text-slate-500"
                          title="ページを削除"
                        >
                          <Trash2 size={11} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Master Pages Section */}
              <div className="flex items-center justify-between border-b border-[#2A2A2A] pb-2 mb-2">
                <div className="flex items-center gap-1.5">
                  <Files size={13} className="text-[#D4AF37]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 font-display">マスター ({pages.filter(p => p.isMaster).length})</h3>
                </div>
                <button
                  onClick={onAddMasterPage}
                  className="text-[10px] bg-[#D4AF37]/10 hover:bg-[#D4AF37]/20 text-[#D4AF37] px-2 py-0.5 rounded border border-[#D4AF37]/30 cursor-pointer transition font-bold"
                >
                  + マスター追加
                </button>
              </div>

              <div className="space-y-1 max-h-36 overflow-y-auto pr-1 bg-[#0C0C0C]/30 p-2 rounded border border-[#2A2A2A]">
                {pages.filter(p => p.isMaster).map((page, index) => (
                  <div
                    key={page.id}
                    onClick={() => setActivePageId(page.id)}
                    className={`flex items-center justify-between px-2 py-1.5 rounded cursor-pointer transition text-xs font-medium group ${
                      activePageId === page.id
                        ? 'bg-indigo-600/10 border border-indigo-500/40 text-white font-bold'
                        : 'hover:bg-[#2A2A2A]/50 border border-transparent text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-mono text-indigo-400">M.{index + 1}</span>
                      <span className="truncate max-w-[130px]">{page.name}</span>
                    </div>

                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeletePage(page.id);
                        }}
                        className="p-1 hover:bg-rose-950/40 hover:text-rose-400 rounded text-slate-500"
                        title="マスターページを削除"
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Elements Layer list */}
            <div className="pt-2">
              <div className="flex items-center justify-between border-b border-[#2A2A2A] pb-2 mb-2">
                <div className="flex items-center gap-1.5">
                  <LayersIcon size={13} className="text-[#D4AF37]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 font-display">レイヤー構造 ({pageElements.length})</h3>
                </div>
                <span className="text-[10px] text-slate-500 font-mono">上が前面</span>
              </div>

              {pageElements.length === 0 ? (
                <div className="text-center py-8 text-slate-600 text-xs border border-dashed border-[#2A2A2A] rounded-lg">
                  このページに要素はありません。<br/>上の「要素を追加」タブから作成してください。
                </div>
              ) : (
                <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1 bg-[#0C0C0C]/30 p-2 rounded border border-[#2A2A2A]">
                  {pageElements.map((el) => (
                    <div
                      key={el.id}
                      onClick={(e) => {
                        if (e.shiftKey) {
                          if (selectedElementIds.includes(el.id)) {
                            setSelectedElementIds(selectedElementIds.filter(id => id !== el.id));
                          } else {
                            setSelectedElementIds([...selectedElementIds, el.id]);
                          }
                        } else {
                          setSelectedElementIds([el.id]);
                        }
                      }}
                      className={`flex items-center justify-between p-2 rounded border transition cursor-pointer text-xs ${
                        selectedElementIds.includes(el.id)
                          ? 'bg-[#2A2A2A] border-[#D4AF37]/50 text-white shadow shadow-black/30'
                          : 'bg-[#1e1e1e]/30 border-transparent hover:bg-[#2A2A2A]/40 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-2 truncate max-w-[140px]">
                        {getElementIcon(el.type, el.shapeType)}
                        <span className="font-medium truncate">{getElementLabel(el)}</span>
                      </div>

                      <div className="flex items-center gap-0.5">
                        {/* Lock */}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleLock(el.id);
                          }}
                          className={`p-1 hover:bg-[#2A2A2A] rounded transition ${el.locked ? 'text-[#D4AF37]' : 'text-slate-600'}`}
                          title={el.locked ? '要素をロック解除' : '要素を移動不可にロック'}
                        >
                          {el.locked ? <Lock size={11} /> : <Unlock size={11} />}
                        </button>

                        {/* Visibility */}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleVisibility(el.id);
                          }}
                          className={`p-1 hover:bg-[#2A2A2A] rounded transition ${el.visible ? 'text-slate-400' : 'text-slate-600'}`}
                          title={el.visible ? '要素を非表示' : '要素を表示'}
                        >
                          {el.visible ? <Eye size={11} /> : <EyeOff size={11} />}
                        </button>

                        {/* Layer order */}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onReorderElement(el.id, 'top');
                          }}
                          className="p-1 hover:bg-[#2A2A2A] text-slate-500 hover:text-indigo-400 rounded"
                          title="最前面に移動"
                        >
                          <ChevronsUp size={11} />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onReorderElement(el.id, 'up');
                          }}
                          className="p-1 hover:bg-[#2A2A2A] text-slate-500 hover:text-slate-300 rounded"
                          title="前面に移動"
                        >
                          <ChevronUp size={11} />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onReorderElement(el.id, 'down');
                          }}
                          className="p-1 hover:bg-[#2A2A2A] text-slate-500 hover:text-slate-300 rounded"
                          title="背面に移動"
                        >
                          <ChevronDown size={11} />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onReorderElement(el.id, 'bottom');
                          }}
                          className="p-1 hover:bg-[#2A2A2A] text-slate-500 hover:text-indigo-400 rounded"
                          title="最背面に移動"
                        >
                          <ChevronsDown size={11} />
                        </button>

                        {/* Delete */}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteElements([el.id]);
                          }}
                          disabled={el.locked}
                          className="p-1 hover:bg-rose-950/40 text-slate-600 hover:text-rose-400 rounded ml-1 disabled:opacity-30 disabled:pointer-events-none"
                          title="削除"
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: TEMPLATES GALLERY */}
        {activeTab === 'templates' && (
          <div className="space-y-4">
            {/* User-saved templates */}
            <div className="space-y-3">
              <div className="border-b border-[#2A2A2A] pb-2 flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#D4AF37] font-display">マイテンプレート</h3>
                  <p className="text-[10px] text-slate-500 mt-0.5">現在のデザインを保存して再利用できます</p>
                </div>
                <button
                  onClick={() => {
                    const name = prompt('テンプレート名を入力してください:');
                    if (name && name.trim()) {
                      onSaveAsUserTemplate?.(name.trim());
                    }
                  }}
                  className="flex items-center gap-1 px-2 py-1 bg-[#D4AF37]/10 hover:bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/30 rounded text-[10px] font-bold cursor-pointer transition shrink-0"
                  title="現在のデザインをマイテンプレートとして保存"
                >
                  <Save size={11} />
                  保存
                </button>
              </div>

              {userTemplates.length === 0 ? (
                <p className="text-[10px] text-slate-600 italic">まだ保存されたテンプレートはありません</p>
              ) : (
                <div className="space-y-2">
                  {userTemplates.map((tmpl) => (
                    <div
                      key={tmpl.id}
                      onClick={() => {
                        if (confirm(`マイテンプレート「${tmpl.name}」を読み込みますか？ 現在編集中のドキュメントはリセットされます。`)) {
                          onLoadUserTemplate?.(tmpl.id);
                        }
                      }}
                      className="group bg-[#222]/30 hover:bg-[#222]/85 border border-[#2A2A2A] hover:border-[#D4AF37]/40 rounded-xl p-3 cursor-pointer transition flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Star size={12} className="text-[#D4AF37] shrink-0" />
                        <span className="text-xs font-bold text-slate-200 group-hover:text-[#D4AF37] transition truncate">
                          {tmpl.name}
                        </span>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          if (confirm(`マイテンプレート「${tmpl.name}」を削除しますか？`)) {
                            onDeleteUserTemplate?.(tmpl.id);
                          }
                        }}
                        className="text-slate-500 hover:text-rose-400 p-1 rounded hover:bg-rose-950/20 transition cursor-pointer shrink-0"
                        title="削除"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="border-b border-[#2A2A2A] pb-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#D4AF37] font-display">クイックスタート</h3>
              <p className="text-[10px] text-slate-500 mt-0.5">デザイン済みのレイアウトから始められます</p>
            </div>

            <div className="space-y-3">
              {TEMPLATES.map((tmpl) => (
                <div
                  key={tmpl.name}
                  onClick={() => {
                    if (confirm(`テンプレート「${tmpl.name}」を読み込みますか？ 現在編集中のドキュメントはリセットされます。`)) {
                      onLoadTemplate(tmpl.name);
                    }
                  }}
                  className="group bg-[#222]/30 hover:bg-[#222]/85 border border-[#2A2A2A] hover:border-[#D4AF37]/40 rounded-xl p-3 cursor-pointer transition flex flex-col gap-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-200 group-hover:text-[#D4AF37] transition">
                      {tmpl.name}
                    </span>
                    <span className="text-[9px] px-1.5 py-0.5 bg-[#0C0C0C] text-[#D4AF37] border border-[#2A2A2A] rounded font-semibold">
                      {tmpl.preset}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-500 leading-relaxed font-sans">
                    {tmpl.description}
                  </p>
                  <div className="text-[9px] text-[#D4AF37] font-semibold group-hover:underline text-right mt-1">
                    適用する →
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
