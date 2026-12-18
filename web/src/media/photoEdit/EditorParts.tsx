import { useEffect, useRef, type ReactNode } from 'react';
import { Crop, Pencil } from 'lucide-react';
import { markupPlan, onScreen, PEN_COLORS, PEN_SIZES, WHOLE_PHOTO, type PenStroke, type Point, type Rect } from '@lilachat/shared';
import { paintStrokes } from './paintMarkup';
import type { EditorTool, Pen } from './useMarkupPointer';

/** The lines over the photo as shown: the same plan as the file, at the screen's size. */
export function StrokesCanvas(props: { box: { width: number; height: number }; shown: Rect; strokes: PenStroke[]; live: Point[] | null; pen: Pen }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { box, shown, strokes, live, pen } = props;
  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    const ratio = window.devicePixelRatio || 1;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, box.width, box.height);
    const all = live ? [...strokes, { ...pen, points: live.length === 1 ? [live[0]!, live[0]!] : live }] : strokes;
    context.translate(shown.x, shown.y);
    paintStrokes(context, markupPlan({ width: shown.width, height: shown.height }, { strokes: all, crop: WHOLE_PHOTO }).strokes);
  }, [box, shown, strokes, live, pen]);
  const ratio = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
  return <canvas ref={canvas} aria-hidden width={Math.round(box.width * ratio)} height={Math.round(box.height * ratio)} className="pointer-events-none absolute inset-0 h-full w-full" />;
}

/** The cut: what stays is clear, the rest goes dark; with «Recortar» its corners can be grabbed. */
export function CropShade(props: { crop: Rect; shown: Rect; handles: boolean }) {
  const frame = onScreen(props.crop, props.shown);
  const corners = ['left-0 top-0 -translate-x-1/2 -translate-y-1/2', 'right-0 top-0 translate-x-1/2 -translate-y-1/2', 'left-0 bottom-0 -translate-x-1/2 translate-y-1/2', 'right-0 bottom-0 translate-x-1/2 translate-y-1/2'];
  return (
    <div data-testid={props.handles ? 'editor-foto-marco' : undefined} aria-hidden className={`pointer-events-none absolute shadow-[0_0_0_9999px_rgb(0_0_0/0.55)] ${props.handles ? 'border-2 border-white' : ''}`} style={{ left: `${frame.x}px`, top: `${frame.y}px`, width: `${frame.width}px`, height: `${frame.height}px` }}>
      {props.handles ? corners.map((place) => <span key={place} className={`absolute h-4 w-4 rounded-full border-2 border-white bg-black ${place}`} />) : null}
    </div>
  );
}

function ToolTab(props: { testId: string; on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" data-testid={props.testId} role="tab" aria-selected={props.on} onClick={props.onClick} className={`flex h-10 items-center gap-2 rounded-full px-4 text-[14px] font-bold transition-colors ${props.on ? 'bg-white text-black' : 'text-white hover:bg-white/10'}`}>
      {props.children}
    </button>
  );
}

export function ToolTabs(props: { tool: EditorTool; onTool: (tool: EditorTool) => void }) {
  return (
    <div role="tablist" aria-label="Herramienta" className="flex justify-center gap-2">
      <ToolTab testId="editor-foto-dibujar" on={props.tool === 'draw'} onClick={() => props.onTool('draw')}><Pencil size={18} /> Dibujar</ToolTab>
      <ToolTab testId="editor-foto-recortar" on={props.tool === 'crop'} onClick={() => props.onTool('crop')}><Crop size={18} /> Recortar</ToolTab>
    </div>
  );
}

/** The width dots grow by this (px) from the finest. */
const DOT_SMALLEST = 6;
const DOT_STEP = 5;

/** Five colors and three widths, the dot growing with the line it draws. */
export function PenPicker(props: { pen: Pen; onPen: (pen: Pen) => void }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
      <div role="group" aria-label="Color" className="flex gap-2">
        {PEN_COLORS.map((color, index) => (
          <button key={color} type="button" data-testid={`editor-foto-color-${index}`} data-color={color} aria-label={`Color ${index + 1}`} aria-pressed={props.pen.color === color} onClick={() => props.onPen({ ...props.pen, color })} className={`h-8 w-8 rounded-full border border-white/40 ${props.pen.color === color ? 'ring-2 ring-white ring-offset-2 ring-offset-black' : ''}`} style={{ backgroundColor: color }} />
        ))}
      </div>
      <div role="group" aria-label="Grosor" className="flex gap-1">
        {PEN_SIZES.map((size, index) => (
          <button key={size.key} type="button" data-testid={`editor-foto-grosor-${size.key}`} aria-label={`Grosor ${size.label.toLowerCase()}`} aria-pressed={props.pen.width === size.width} onClick={() => props.onPen({ ...props.pen, width: size.width })} className={`grid h-10 w-10 place-items-center rounded-full ${props.pen.width === size.width ? 'bg-white/20' : 'hover:bg-white/10'}`}>
            <span className="rounded-full" style={{ width: DOT_SMALLEST + index * DOT_STEP, height: DOT_SMALLEST + index * DOT_STEP, backgroundColor: props.pen.color }} />
          </button>
        ))}
      </div>
    </div>
  );
}
