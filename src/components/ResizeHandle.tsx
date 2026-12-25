import React, { useCallback } from 'react';
import { LEFT_HELD } from '../utils/mouse';

interface ResizeHandleProps {
  /** Which side pane this handle resizes. 'left' grows with rightward drag; 'right' grows with leftward drag. */
  side: 'left' | 'right';
  width: number;
  setWidth: (w: number) => void;
  min?: number;
  max?: number;
}

// A thin vertical divider that resizes an adjacent panel by dragging.
export const ResizeHandle: React.FC<ResizeHandleProps> = ({ side, width, setWidth, min = 220, max = 640 }) => {
  const onMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (e.button !== 0) return;
      e.preventDefault();
      const startX = e.clientX;
      const startWidth = width;

      const onMove = (ev: MouseEvent) => {
        // The release can be missed, e.g. when another window took over.
        if (!(ev.buttons & LEFT_HELD)) {
          onUp();
          return;
        }
        const delta = ev.clientX - startX;
        const next = side === 'left' ? startWidth + delta : startWidth - delta;
        setWidth(Math.max(min, Math.min(max, next)));
      };
      const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
      };

      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    },
    [side, width, setWidth, min, max]
  );

  return (
    <div
      onMouseDown={onMouseDown}
      className="dtp-no-print shrink-0 w-1.5 cursor-col-resize bg-transparent hover:bg-indigo-500/60 active:bg-indigo-500 transition-colors z-30"
      title="ドラッグして幅を変更"
    />
  );
};
