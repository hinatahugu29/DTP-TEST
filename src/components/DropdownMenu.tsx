import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';

export interface MenuItem {
  label: string;
  /** Second line saying what the item is good for. */
  hint?: string;
  icon?: React.ReactNode;
  onSelect: () => void;
  danger?: boolean;
  /** Draw a divider above this item. */
  separated?: boolean;
}

interface DropdownMenuProps {
  label: string;
  icon?: React.ReactNode;
  items: MenuItem[];
  primary?: boolean;
}

export const DropdownMenu: React.FC<DropdownMenuProps> = ({ label, icon, items, primary }) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    rootRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!open) return;
    // Keep Delete, arrows etc. from also acting on the selected elements.
    e.stopPropagation();
    if (e.key === 'Escape') {
      setOpen(false);
      buttonRef.current?.focus();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const entries = [...rootRef.current!.querySelectorAll<HTMLElement>('[role="menuitem"]')];
      const at = entries.indexOf(document.activeElement as HTMLElement);
      const step = e.key === 'ArrowDown' ? 1 : -1;
      entries[(at + step + entries.length) % entries.length]?.focus();
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  };

  return (
    <div className="relative" ref={rootRef} onKeyDown={handleKeyDown}>
      <button
        ref={buttonRef}
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-semibold whitespace-nowrap cursor-pointer transition border ${
          primary
            ? 'bg-[#D4AF37] hover:bg-amber-400 border-transparent text-black'
            : 'bg-[#222] hover:bg-[#2A2A2A] border-[#333] text-gray-200'
        }`}
      >
        {icon}
        <span>{label}</span>
        <ChevronDown size={12} />
      </button>
      {open && (
        <div
          role="menu"
          aria-label={label}
          className="absolute right-0 top-full mt-1 z-[200] w-72 bg-[#1b1b1b] border border-[#333] rounded-lg shadow-2xl shadow-black/60 p-1"
        >
          {items.map((item) => (
            <React.Fragment key={item.label}>
              {item.separated && <div className="my-1 border-t border-[#333]" />}
              <button
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  item.onSelect();
                }}
                className={`w-full flex items-start gap-2.5 text-left rounded px-2.5 py-2 cursor-pointer outline-none hover:bg-[#2A2A2A] focus-visible:bg-[#2A2A2A] ${
                  item.danger ? 'text-rose-400' : 'text-gray-200'
                }`}
              >
                <span className="mt-0.5 shrink-0">{item.icon}</span>
                <span>
                  <span className="block text-xs font-semibold">{item.label}</span>
                  {item.hint && (
                    <span className="block text-[10px] text-gray-500 leading-snug mt-0.5">
                      {item.hint}
                    </span>
                  )}
                </span>
              </button>
            </React.Fragment>
          ))}
        </div>
      )}
    </div>
  );
};
