import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Circle as CircleIcon,
  Eraser,
  MapPin,
  Pen,
  Undo2,
  X,
} from 'lucide-react';
import type {
  AnnotationTool,
  CleaningArea,
  CleaningPhoto,
  NormalizedPoint,
  PhotoAnnotation,
  PhotoStatus,
} from '../types/cleaning';
import {
  drawAnnotationsOnContext,
  loadImageElement,
  renderAnnotatedDataUrl,
} from '../utils/canvasAnnotations';

interface PhotoAnnotatorModalProps {
  photo: CleaningPhoto;
  areas: CleaningArea[];
  onSave: (updated: {
    photoId: string;
    areaId: string;
    status: PhotoStatus;
    note: string;
    annotations: PhotoAnnotation[];
    annotatedSrc: string;
  }) => void;
  onClose: () => void;
}

const INK_COLORS = [
  { hex: '#0f766e', name: 'Teal' },
  { hex: '#d97706', name: 'Amber' },
  { hex: '#dc2626', name: 'Red' },
  { hex: '#ffffff', name: 'White' },
];

export const PhotoAnnotatorModal: React.FC<PhotoAnnotatorModalProps> = ({
  photo,
  areas,
  onSave,
  onClose,
}) => {
  const [tool, setTool] = useState<AnnotationTool>('pin');
  const [color, setColor] = useState('#0f766e');
  const [annotations, setAnnotations] = useState<PhotoAnnotation[]>(photo.annotations);
  const [areaId, setAreaId] = useState(photo.areaId);
  const [status, setStatus] = useState<PhotoStatus>(photo.status);
  const [note, setNote] = useState(photo.note);
  const [pinLabelInput, setPinLabelInput] = useState('Sanitized');
  const [isSaving, setIsSaving] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const activeStrokeRef = useRef<PhotoAnnotation | null>(null);
  const isDrawingRef = useRef(false);

  const redrawCanvas = (list: PhotoAnnotation[], draft?: PhotoAnnotation | null) => {
    const canvas = canvasRef.current;
    const img = imageRef.current;
    if (!canvas || !img) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    drawAnnotationsOnContext(ctx, canvas.width, canvas.height, draft ? [...list, draft] : list);
  };

  useEffect(() => {
    let cancelled = false;
    loadImageElement(photo.originalSrc)
      .then((img) => {
        if (cancelled) return;
        imageRef.current = img;
        const canvas = canvasRef.current;
        if (!canvas) return;
        const maxW = 960;
        const scale = Math.min(1, maxW / (img.naturalWidth || 960));
        canvas.width = Math.max(1, Math.round((img.naturalWidth || 960) * scale));
        canvas.height = Math.max(1, Math.round((img.naturalHeight || 720) * scale));
        redrawCanvas(annotations);
      })
      .catch(() => {
        // Fallback handled gracefully
      });
    return () => {
      cancelled = true;
    };
  }, [photo.originalSrc]);

  useEffect(() => {
    redrawCanvas(annotations);
  }, [annotations]);

  const getNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>): NormalizedPoint => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0.5, y: 0.5 };
    const rect = canvas.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    return { x, y };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getNormalizedPoint(e);
    if (tool === 'pin') {
      const nextPin: PhotoAnnotation = {
        id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'pin',
        color,
        position: pt,
        label: pinLabelInput.trim() || 'Checked',
      };
      setAnnotations((prev) => [...prev, nextPin]);
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;

    if (tool === 'pen') {
      activeStrokeRef.current = {
        id: `ann-${Date.now()}`,
        type: 'pen',
        color,
        strokeWidth: 4,
        points: [pt],
      };
    } else {
      activeStrokeRef.current = {
        id: `ann-${Date.now()}`,
        type: tool,
        color,
        strokeWidth: 4,
        start: pt,
        end: pt,
      };
    }
    redrawCanvas(annotations, activeStrokeRef.current);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !activeStrokeRef.current) return;
    const pt = getNormalizedPoint(e);
    if (activeStrokeRef.current.type === 'pen') {
      activeStrokeRef.current = {
        ...activeStrokeRef.current,
        points: [...activeStrokeRef.current.points, pt],
      };
    } else if (
      activeStrokeRef.current.type === 'arrow' ||
      activeStrokeRef.current.type === 'circle'
    ) {
      activeStrokeRef.current = {
        ...activeStrokeRef.current,
        end: pt,
      };
    }
    redrawCanvas(annotations, activeStrokeRef.current);
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current || !activeStrokeRef.current) return;
    isDrawingRef.current = false;
    const finished = activeStrokeRef.current;
    activeStrokeRef.current = null;
    setAnnotations((prev) => [...prev, finished]);
  };

  const handleUndo = () => {
    setAnnotations((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    setAnnotations([]);
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const areaName = areas.find((a) => a.id === areaId)?.name ?? 'Cleaned Area';
      const dateStr = new Date(photo.capturedAt).toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
      });
      const annotatedSrc = await renderAnnotatedDataUrl(
        photo.originalSrc,
        annotations,
        `${areaName} · ${dateStr}`
      );
      onSave({
        photoId: photo.id,
        areaId,
        status,
        note: note.trim(),
        annotations,
        annotatedSrc,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const tools: {
    id: AnnotationTool;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'pin', label: 'Pin Label', icon: MapPin },
    { id: 'arrow', label: 'Arrow', icon: ArrowUpRight },
    { id: 'circle', label: 'Circle', icon: CircleIcon },
    { id: 'pen', label: 'Draw', icon: Pen },
  ];

  const statusOptions: { value: PhotoStatus; label: string }[] = [
    { value: 'cleaned', label: 'Cleaned' },
    { value: 'follow-up', label: 'Needs Follow-up' },
    { value: 'before', label: 'Before' },
    { value: 'after', label: 'After' },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="annotator-dialog-title"
      className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
    >
      <div className="w-full max-w-5xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
        <div className="flex items-center justify-between px-4 sm:px-5 py-3 border-b border-slate-200">
          <div>
            <h2
              id="annotator-dialog-title"
              className="font-display text-base sm:text-lg font-semibold text-slate-900"
            >
              Annotate &amp; Organize Photo
            </h2>
            <p className="text-xs text-slate-500">
              {photo.fileName} · {annotations.length} annotation
              {annotations.length === 1 ? '' : 's'}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close photo annotator"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-500 hover:text-slate-900 rounded-xl cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Canvas & Tools */}
          <div className="lg:col-span-8 bg-slate-950 p-3 sm:p-4 flex flex-col gap-3">
            {/* Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900 border border-slate-800 rounded-xl p-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {tools.map((t) => {
                  const Icon = t.icon;
                  const active = tool === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTool(t.id)}
                      className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                        active
                          ? 'bg-teal-600 text-white'
                          : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5">
                {INK_COLORS.map((swatch) => (
                  <button
                    key={swatch.hex}
                    type="button"
                    aria-label={`Select ${swatch.name} ink`}
                    onClick={() => setColor(swatch.hex)}
                    className={`w-7 h-7 rounded-full border-2 transition-transform cursor-pointer ${
                      color === swatch.hex
                        ? 'border-white scale-110'
                        : 'border-slate-600 opacity-80 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: swatch.hex }}
                  />
                ))}

                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={annotations.length === 0}
                  aria-label="Undo last annotation"
                  className="inline-flex items-center gap-1 min-h-[38px] px-2.5 text-xs font-medium text-slate-200 bg-slate-800 rounded-lg hover:bg-slate-700 disabled:opacity-40 cursor-pointer ml-1"
                >
                  <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Undo</span>
                </button>

                <button
                  type="button"
                  onClick={handleClear}
                  disabled={annotations.length === 0}
                  aria-label="Clear all annotations"
                  className="inline-flex items-center gap-1 min-h-[38px] px-2.5 text-xs font-medium text-slate-200 bg-slate-800 rounded-lg hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  <Eraser className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Clear</span>
                </button>
              </div>
            </div>

            {tool === 'pin' && (
              <div className="flex flex-wrap items-center gap-2 bg-slate-900/90 border border-slate-800 rounded-xl px-3 py-2">
                <label
                  htmlFor="pin-callout-input"
                  className="text-xs font-medium text-slate-300 shrink-0"
                >
                  Pin Callout Text:
                </label>
                <input
                  id="pin-callout-input"
                  type="text"
                  value={pinLabelInput}
                  onChange={(e) => setPinLabelInput(e.target.value)}
                  placeholder="Tap photo to place callout"
                  className="flex-1 min-w-[160px] min-h-[36px] px-2.5 py-1 text-xs text-white bg-slate-800 border border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
                <span className="text-[11px] text-slate-400">
                  Tap anywhere on the photo to drop a numbered pin
                </span>
              </div>
            )}

            <div className="flex items-center justify-center bg-slate-900 rounded-xl overflow-hidden">
              <canvas
                ref={canvasRef}
                data-testid="annotation-canvas"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className="max-w-full max-h-[55vh] object-contain touch-none cursor-crosshair"
              />
            </div>
          </div>

          {/* Right: Metadata & Save */}
          <div className="lg:col-span-4 p-4 sm:p-5 flex flex-col justify-between gap-4 bg-white">
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="annotator-area-select"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Room / Area
                </label>
                <select
                  id="annotator-area-select"
                  value={areaId}
                  onChange={(e) => setAreaId(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                >
                  {areas.map((area) => (
                    <option key={area.id} value={area.id}>
                      {area.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="annotator-status-select"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Photo Status
                </label>
                <select
                  id="annotator-status-select"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as PhotoStatus)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                >
                  {statusOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="annotator-note-input"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Inspection Note
                </label>
                <textarea
                  id="annotator-note-input"
                  rows={4}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Describe work completed or issues spotted..."
                  className="w-full px-3 py-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
            </div>

            <div className="space-y-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                disabled={isSaving}
                onClick={handleSave}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-xl hover:bg-teal-800 transition-colors disabled:opacity-60 cursor-pointer"
              >
                <Check className="w-4 h-4" aria-hidden="true" />
                <span>{isSaving ? 'Rendering...' : 'Save Annotations'}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-full min-h-[42px] px-4 py-2 text-sm font-medium text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
