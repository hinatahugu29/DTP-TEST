import React, { useId } from 'react';
import { DTPElement } from '../types';

interface ArrowShapeProps {
  color: string;
  strokeWidth: number;
  dash?: string;
  dashCap?: 'round';
}

const ArrowShape: React.FC<ArrowShapeProps> = ({ color, strokeWidth, dash, dashCap }) => {
  // The same element is mounted several times (canvas, print deck, once per page
  // for masters). A shared marker id would resolve to the first copy, which is
  // inside the hidden editor while printing — and the arrowhead would vanish.
  const markerId = `arrowhead-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <svg className="w-full h-full" viewBox="0 0 100 100" preserveAspectRatio="none">
      <defs>
        {/* Small arrowhead, kept inside the element bounds (refX near the tip). */}
        <marker id={markerId} markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto">
          <polygon points="0,0 5,2.5 0,5" fill={color} />
        </marker>
      </defs>
      <line
        x1="6"
        y1="50"
        x2="84"
        y2="50"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeDasharray={dash}
        strokeLinecap={dashCap}
        markerEnd={`url(#${markerId})`}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
};

// Shared SVG/div shape renderer used by both the on-screen Canvas and the
// print/export container so the two never diverge.
export const renderShape = (el: DTPElement) => {
  const fill = el.fillColor || 'transparent';
  const stroke = el.borderColor || '#334155';
  const strokeW = el.borderWidth || 0;
  const rounded = el.borderRadius || 0;

  // Translate the border style into an SVG stroke dash pattern (px units, since
  // strokes below use non-scaling-stroke). Dotted uses round caps to render dots.
  const dash = el.borderStyle === 'dashed' ? '7 5' : el.borderStyle === 'dotted' ? '1 6' : undefined;
  const dashCap: 'round' | undefined = el.borderStyle === 'dotted' ? 'round' : undefined;

  switch (el.shapeType) {
    case 'circle':
      return (
        <svg className="w-full h-full">
          <ellipse
            cx="50%"
            cy="50%"
            rx={`calc(50% - ${strokeW / 2}px)`}
            ry={`calc(50% - ${strokeW / 2}px)`}
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeW}
            strokeDasharray={dash}
            strokeLinecap={dashCap}
          />
        </svg>
      );
    case 'triangle':
      return (
        <svg className="w-full h-full" viewBox="0 0 100 100" preserveAspectRatio="none">
          <polygon
            points="50,0 100,100 0,100"
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeW}
            strokeDasharray={dash}
            strokeLinecap={dashCap}
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      );
    case 'line':
      return (
        <svg className="w-full h-full" viewBox="0 0 100 10" preserveAspectRatio="none">
          <line
            x1="0"
            y1="5"
            x2="100"
            y2="5"
            stroke={fill !== 'transparent' ? fill : stroke}
            strokeWidth={strokeW || 3}
            strokeDasharray={dash}
            strokeLinecap={dashCap}
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      );
    case 'arrow':
      return (
        <ArrowShape
          color={fill !== 'transparent' ? fill : stroke}
          strokeWidth={strokeW || 4}
          dash={dash}
          dashCap={dashCap}
        />
      );
    case 'star':
      return (
        <svg className="w-full h-full" viewBox="0 0 24 24" preserveAspectRatio="none">
          <polygon
            points="12,2 15,9 22,9 17,14 19,21 12,17 5,21 7,14 2,9 9,9"
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeW / 4}
            strokeDasharray={dash}
            strokeLinecap={dashCap}
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      );
    case 'rectangle':
    default:
      return (
        <div
          className="w-full h-full"
          style={{
            backgroundColor: fill,
            border: strokeW > 0 ? `${strokeW}px ${el.borderStyle || 'solid'} ${stroke}` : 'none',
            borderRadius: `${rounded}px`,
          }}
        />
      );
  }
};

// The Inspector stores weights by name, but CSS only knows 'normal' and 'bold';
// anything else ('semibold', 'black', ...) is dropped as invalid unless mapped.
const FONT_WEIGHTS: Record<string, number> = {
  light: 300,
  normal: 400,
  medium: 500,
  semibold: 600,
  bold: 700,
  black: 900,
};

export const getFontWeightStyle = (weight: string | undefined): number | string =>
  FONT_WEIGHTS[weight ?? 'normal'] ?? weight ?? 400;

// Map the app's font tokens to concrete CSS font-family strings. Unknown values
// (e.g. raw family strings from templates like '"Yu Gothic", sans-serif') pass
// through unchanged.
export const getFontFamilyStyle = (font: string | undefined): string => {
  switch (font) {
    case 'serif':
      return '"Playfair Display", "Cormorant Garamond", serif';
    case 'display':
      return '"Space Grotesk", sans-serif';
    case 'mono':
      return '"JetBrains Mono", monospace';
    case 'sans-serif':
    case undefined:
      return '"Inter", sans-serif';
    default:
      return font;
  }
};
