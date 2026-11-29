import React, { useRef, useState } from 'react';
import { Copy, RotateCw, Trash2 } from 'lucide-react';
import { CanvasShape, ShapeKind } from '../types';

interface ShapeOverlayLayerProps {
  shapes: CanvasShape[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onChange: (shapes: CanvasShape[]) => void;
  interactive: boolean;
}

export const SHAPE_PALETTE: { kind: ShapeKind; labelAr: string }[] = [
  { kind: 'square', labelAr: 'مربع' },
  { kind: 'rectangle', labelAr: 'مستطيل' },
  { kind: 'circle', labelAr: 'دائرة' },
  { kind: 'triangle', labelAr: 'مثلث' },
  { kind: 'arrow-right', labelAr: 'سهم يمين' },
  { kind: 'arrow-left', labelAr: 'سهم يسار' },
  { kind: 'arrow-up', labelAr: 'سهم أعلى' },
  { kind: 'arrow-down', labelAr: 'سهم أسفل' },
  { kind: 'star', labelAr: 'نجمة' },
];

function renderSvgShape(shape: CanvasShape) {
  const fill = shape.filled ? shape.fillColor : 'transparent';
  const stroke = shape.strokeColor;
  const sw = shape.strokeWidth;

  switch (shape.kind) {
    case 'circle':
      return (
        <ellipse
          cx="50"
          cy="50"
          rx="45"
          ry="45"
          fill={fill}
          stroke={stroke}
          strokeWidth={sw}
          vectorEffect="non-scaling-stroke"
        />
      );
    case 'triangle':
      return (
        <polygon
          points="50,6 94,92 6,92"
          fill={fill}
          stroke={stroke}
          strokeWidth={sw}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      );
    case 'arrow-right':
      return (
        <polygon
          points="5,32 62,32 62,12 95,50 62,88 62,68 5,68"
          fill={fill}
          stroke={stroke}
          strokeWidth={sw}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      );
    case 'arrow-left':
      return (
        <polygon
          points="95,32 38,32 38,12 5,50 38,88 38,68 95,68"
          fill={fill}
          stroke={stroke}
          strokeWidth={sw}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      );
    case 'arrow-up':
      return (
        <polygon
          points="32,95 32,38 12,38 50,5 88,38 68,38 68,95"
          fill={fill}
          stroke={stroke}
          strokeWidth={sw}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      );
    case 'arrow-down':
      return (
        <polygon
          points="32,5 32,62 12,62 50,95 88,62 68,62 68,5"
          fill={fill}
          stroke={stroke}
          strokeWidth={sw}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      );
    case 'star':
      return (
        <polygon
          points="50,5 63,36 96,38 70,59 79,92 50,73 21,92 30,59 4,38 37,36"
          fill={fill}
          stroke={stroke}
          strokeWidth={sw}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      );
    default:
      return (
        <rect
          x="4"
          y="4"
          width="92"
          height="92"
          rx="6"
          fill={fill}
          stroke={stroke}
          strokeWidth={sw}
          vectorEffect="non-scaling-stroke"
        />
      );
  }
}

export const ShapeOverlayLayer: React.FC<ShapeOverlayLayerProps> = ({
  shapes,
  selectedId,
  onSelect,
  onChange,
  interactive,
}) => {
  const layerRef = useRef<HTMLDivElement>(null);
  const [dragState, setDragState] = useState<{
    id: string;
    mode: 'move' | 'resize' | 'rotate';
    startX: number;
    startY: number;
    orig: CanvasShape;
  } | null>(null);

  const updateShape = (id: string, patch: Partial<CanvasShape>) => {
    onChange(shapes.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragState) return;
    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;
    const { orig, mode, id } = dragState;

    if (mode === 'move') {
      updateShape(id, {
        x: Math.max(0, orig.x + dx),
        y: Math.max(0, orig.y + dy),
      });
    } else if (mode === 'resize') {
      updateShape(id, {
        width: Math.max(28, orig.width + dx),
        height: Math.max(28, orig.height + dy),
      });
    } else if (mode === 'rotate') {
      const rect = layerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const centerX = rect.left + orig.x + orig.width / 2;
      const centerY = rect.top + orig.y + orig.height / 2;
      const angle = (Math.atan2(e.clientY - centerY, e.clientX - centerX) * 180) / Math.PI + 90;
      updateShape(id, { rotation: Math.round((angle + 360) % 360) });
    }
  };

  const handlePointerUp = () => {
    setDragState(null);
  };

  return (
    <div
      ref={layerRef}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
      className={`absolute inset-0 overflow-hidden ${interactive ? 'pointer-events-auto' : 'pointer-events-none'}`}
      onClick={(e) => {
        if (e.target === layerRef.current) onSelect(null);
      }}
    >
      {shapes.map((shape) => {
        const isSelected = interactive && selectedId === shape.id;
        return (
          <div
            key={shape.id}
            style={{
              left: shape.x,
              top: shape.y,
              width: shape.width,
              height: shape.height,
              transform: `rotate(${shape.rotation}deg)`,
              opacity: shape.opacity,
              touchAction: 'none',
            }}
            onPointerDown={(e) => {
              if (!interactive) return;
              e.stopPropagation();
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              onSelect(shape.id);
              setDragState({
                id: shape.id,
                mode: 'move',
                startX: e.clientX,
                startY: e.clientY,
                orig: { ...shape },
              });
            }}
            className={`absolute pointer-events-auto select-none ${
              interactive ? 'cursor-move' : 'cursor-pointer'
            } ${isSelected ? 'ring-2 ring-amber-400 ring-offset-2 ring-offset-transparent rounded' : ''}`}
          >
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-full overflow-visible">
              {renderSvgShape(shape)}
            </svg>

            {isSelected && (
              <>
                {/* Free Rotate Knob */}
                <button
                  type="button"
                  title="تدوير حر"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setDragState({
                      id: shape.id,
                      mode: 'rotate',
                      startX: e.clientX,
                      startY: e.clientY,
                      orig: { ...shape },
                    });
                  }}
                  className="absolute -top-7 left-1/2 -translate-x-1/2 w-6 h-6 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shadow-lg cursor-grab"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>

                {/* Free Resize Handle (Bottom-Right) */}
                <div
                  title="تغيير الحجم بحرية"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setDragState({
                      id: shape.id,
                      mode: 'resize',
                      startX: e.clientX,
                      startY: e.clientY,
                      orig: { ...shape },
                    });
                  }}
                  className="absolute -bottom-2 -right-2 w-5 h-5 rounded-full bg-emerald-400 border-2 border-slate-950 shadow cursor-nwse-resize"
                />

                {/* Quick Duplicate & Delete */}
                <div className="absolute -bottom-8 left-0 flex items-center gap-1 bg-slate-900/95 border border-slate-700 rounded-lg px-1.5 py-0.5 shadow-lg">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const copy: CanvasShape = {
                        ...shape,
                        id: `shape_${Date.now().toString(36)}`,
                        x: shape.x + 20,
                        y: shape.y + 20,
                      };
                      onChange([...shapes, copy]);
                      onSelect(copy.id);
                    }}
                    className="p-1 text-sky-300 hover:text-sky-200"
                    title="نسخ الشكل"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onChange(shapes.filter((s) => s.id !== shape.id));
                      onSelect(null);
                    }}
                    className="p-1 text-rose-400 hover:text-rose-300"
                    title="حذف الشكل"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
};
