import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Loader2, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import {
  CompressedImageResult,
  cropAndCompressImage,
} from '../utils/imageCompressor';

interface AvatarCropModalProps {
  file: File;
  onCancel: () => void;
  onCropped: (result: CompressedImageResult) => void;
}

const VIEWPORT_SIZE = 280;
const MIN_ZOOM = 1;
const MAX_ZOOM = 3;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function AvatarCropModal({ file, onCancel, onCropped }: AvatarCropModalProps) {
  const { t } = useLanguage();
  const [objectUrl, setObjectUrl] = useState<string>('');
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const cropBoxRef = useRef<HTMLDivElement | null>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchBaseDistanceRef = useRef<number | null>(null);
  const pinchBaseZoomRef = useRef<number>(1);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setObjectUrl(url);
    setNaturalSize(null);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setError(null);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file]);

  const baseScale = useMemo(() => {
    if (!naturalSize || naturalSize.width === 0 || naturalSize.height === 0) return 1;
    return Math.max(VIEWPORT_SIZE / naturalSize.width, VIEWPORT_SIZE / naturalSize.height);
  }, [naturalSize]);

  const clampOffset = useCallback(
    (nextX: number, nextY: number, targetZoom: number) => {
      if (!naturalSize) return { x: 0, y: 0 };
      const renderedW = naturalSize.width * baseScale * targetZoom;
      const renderedH = naturalSize.height * baseScale * targetZoom;
      const maxX = Math.max(0, (renderedW - VIEWPORT_SIZE) / 2);
      const maxY = Math.max(0, (renderedH - VIEWPORT_SIZE) / 2);
      return {
        x: clamp(nextX, -maxX, maxX),
        y: clamp(nextY, -maxY, maxY),
      };
    },
    [naturalSize, baseScale]
  );

  const updateZoom = useCallback(
    (nextZoomRaw: number) => {
      const nextZoom = clamp(Number(nextZoomRaw.toFixed(3)), MIN_ZOOM, MAX_ZOOM);
      setZoom((prevZoom) => {
        const ratio = prevZoom > 0 ? nextZoom / prevZoom : 1;
        setOffset((prevOffset) => clampOffset(prevOffset.x * ratio, prevOffset.y * ratio, nextZoom));
        return nextZoom;
      });
    },
    [clampOffset]
  );

  const handleReset = () => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!naturalSize) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      pinchBaseDistanceRef.current = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchBaseZoomRef.current = zoom;
    } else {
      pinchBaseDistanceRef.current = null;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!naturalSize || !pointersRef.current.has(e.pointerId)) return;
    const prevPoint = pointersRef.current.get(e.pointerId)!;
    const nextPoint = { x: e.clientX, y: e.clientY };
    pointersRef.current.set(e.pointerId, nextPoint);

    if (pointersRef.current.size === 1) {
      const dx = nextPoint.x - prevPoint.x;
      const dy = nextPoint.y - prevPoint.y;
      setOffset((prev) => clampOffset(prev.x + dx, prev.y + dy, zoom));
    } else if (pointersRef.current.size === 2 && pinchBaseDistanceRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (pinchBaseDistanceRef.current > 0) {
        const nextZoom = clamp(
          pinchBaseZoomRef.current * (dist / pinchBaseDistanceRef.current),
          MIN_ZOOM,
          MAX_ZOOM
        );
        updateZoom(nextZoom);
      }
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchBaseDistanceRef.current = null;
    }
  };

  useEffect(() => {
    const el = cropBoxRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!naturalSize) return;
      e.preventDefault();
      const delta = -e.deltaY * 0.0018;
      updateZoom(zoom + delta);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [naturalSize, zoom, updateZoom]);

  const handleApplyCrop = async () => {
    const imgEl = imgRef.current;
    if (!imgEl || !naturalSize || applying) return;

    setApplying(true);
    setError(null);
    try {
      const effectiveScale = baseScale * zoom;
      const renderedW = naturalSize.width * effectiveScale;
      const renderedH = naturalSize.height * effectiveScale;
      const clamped = clampOffset(offset.x, offset.y, zoom);

      const sx = ((renderedW - VIEWPORT_SIZE) / 2 - clamped.x) / effectiveScale;
      const sy = ((renderedH - VIEWPORT_SIZE) / 2 - clamped.y) / effectiveScale;
      const sSize = VIEWPORT_SIZE / effectiveScale;

      const compressed = await cropAndCompressImage(
        imgEl,
        {
          sx,
          sy,
          sWidth: sSize,
          sHeight: sSize,
        },
        512
      );
      onCropped(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not crop image.');
    } finally {
      setApplying(false);
    }
  };

  const renderedWidth = naturalSize ? naturalSize.width * baseScale * zoom : VIEWPORT_SIZE;
  const renderedHeight = naturalSize ? naturalSize.height * baseScale * zoom : VIEWPORT_SIZE;
  const clampedOffset = clampOffset(offset.x, offset.y, zoom);

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-sm bg-[#0D0F12] border border-[#2F3336] rounded-3xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#2F3336]">
          <h3 className="text-base font-display font-bold text-[#E7E9EA]">
            {t.cropAvatarTitle}
          </h3>
          <button
            type="button"
            onClick={onCancel}
            aria-label={t.cancel}
            className="w-9 h-9 rounded-full hover:bg-[#16181C] text-[#71767B] hover:text-[#E7E9EA] flex items-center justify-center transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-[#71767B] text-center">{t.cropDragZoomHint}</p>

          {/* Interactive Square Crop Area with Circular Mask Overlay */}
          <div className="flex justify-center">
            <div
              ref={cropBoxRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerEnd}
              onPointerCancel={handlePointerEnd}
              style={{ width: VIEWPORT_SIZE, height: VIEWPORT_SIZE }}
              className="relative overflow-hidden rounded-2xl border border-[#2F3336] bg-black flex items-center justify-center touch-none select-none cursor-grab active:cursor-grabbing"
            >
              {objectUrl && (
                <img
                  ref={imgRef}
                  src={objectUrl}
                  alt="Avatar crop preview"
                  draggable={false}
                  onLoad={(e) => {
                    const el = e.currentTarget;
                    if (el.naturalWidth > 0 && el.naturalHeight > 0) {
                      setNaturalSize({ width: el.naturalWidth, height: el.naturalHeight });
                    } else {
                      setError('Could not decode selected image file.');
                    }
                  }}
                  onError={() => setError('Could not decode selected image file.')}
                  style={{
                    width: renderedWidth,
                    height: renderedHeight,
                    maxWidth: 'none',
                    maxHeight: 'none',
                    transform: `translate(${clampedOffset.x}px, ${clampedOffset.y}px)`,
                  }}
                  className="pointer-events-none select-none shrink-0"
                />
              )}

              {/* Circular mask ring showing final profile framing */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-[#D4FF2A]/85"
                style={{
                  boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.62)',
                }}
              />

              {!naturalSize && !error && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/70">
                  <Loader2 className="w-6 h-6 animate-spin text-[#D4FF2A]" />
                </div>
              )}
            </div>
          </div>

          {/* Zoom Slider & Reset */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => updateZoom(zoom - 0.15)}
              disabled={!naturalSize || zoom <= MIN_ZOOM}
              aria-label="Zoom out"
              className="w-9 h-9 rounded-full border border-[#2F3336] bg-black text-[#E7E9EA] flex items-center justify-center hover:bg-[#16181C] disabled:opacity-40 transition-colors shrink-0"
            >
              <ZoomOut className="w-4 h-4" />
            </button>

            <input
              type="range"
              aria-label={t.cropZoomLabel}
              min={MIN_ZOOM}
              max={MAX_ZOOM}
              step={0.01}
              value={zoom}
              disabled={!naturalSize}
              onChange={(e) => updateZoom(parseFloat(e.target.value))}
              className="flex-1 accent-[#D4FF2A] cursor-pointer"
            />

            <button
              type="button"
              onClick={() => updateZoom(zoom + 0.15)}
              disabled={!naturalSize || zoom >= MAX_ZOOM}
              aria-label="Zoom in"
              className="w-9 h-9 rounded-full border border-[#2F3336] bg-black text-[#E7E9EA] flex items-center justify-center hover:bg-[#16181C] disabled:opacity-40 transition-colors shrink-0"
            >
              <ZoomIn className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleReset}
              disabled={!naturalSize || (zoom === 1 && offset.x === 0 && offset.y === 0)}
              aria-label={t.cropReset}
              title={t.cropReset}
              className="w-9 h-9 rounded-full border border-[#2F3336] bg-black text-[#71767B] hover:text-[#E7E9EA] flex items-center justify-center hover:bg-[#16181C] disabled:opacity-40 transition-colors shrink-0"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>

          {error && <p className="text-xs text-[#F4212E] text-center">{error}</p>}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[42px] px-4 py-2 rounded-full border border-[#2F3336] text-xs font-semibold text-[#E7E9EA] hover:bg-[#16181C] transition-colors"
            >
              {t.cancel}
            </button>
            <button
              type="button"
              disabled={!naturalSize || applying}
              onClick={handleApplyCrop}
              className="min-h-[42px] px-5 py-2 rounded-full bg-[#D4FF2A] text-black text-xs font-bold inline-flex items-center gap-1.5 hover:opacity-90 disabled:opacity-50 transition-opacity"
            >
              {applying ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Check className="w-3.5 h-3.5" />
              )}
              {t.cropApply}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
