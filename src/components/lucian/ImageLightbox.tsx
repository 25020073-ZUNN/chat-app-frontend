/* Lucian UX/UI Prompt #061 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#061 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, X } from 'lucide-react';
import { downloadAuthorizedFile } from '../../api/media';
import { useAuthorizedMedia } from '../../hooks/useAuthorizedMedia';
import type { AttachmentResponse } from '../../types/chat';
import './ImageLightbox.css';

export interface LightboxOriginRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface ImageLightboxProps {
  images: AttachmentResponse[];
  initialIndex: number;
  originRect: LightboxOriginRect | null;
  onClose: () => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ImageLightbox({
  images,
  initialIndex,
  originRect,
  onClose,
}: ImageLightboxProps) {
  const [currentIndex, setCurrentIndex] = useState(
    Math.max(0, Math.min(initialIndex, images.length - 1))
  );
  const [isReady, setIsReady] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const scrimRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const closingRef = useRef(false);

  const zoomRef = useRef(1);
  const txRef = useRef(0);
  const tyRef = useRef(0);
  const dragRef = useRef<{
    mode: '' | 'wait' | 'pan' | 'down' | 'side';
    sx: number;
    sy: number;
    ox: number;
    oy: number;
  }>({ mode: '', sx: 0, sy: 0, ox: 0, oy: 0 });

  const currentItem = images[currentIndex] ?? images[0];
  const resolvedSrc = useAuthorizedMedia(currentItem?.url);

  const prefersReducedMotion = () =>
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const applyZoom = useCallback((nextZoom: number, cx?: number, cy?: number) => {
    const view = viewRef.current;
    const stage = stageRef.current;
    if (!view || !stage) return;

    const W = view.clientWidth || window.innerWidth;
    const H = view.clientHeight || window.innerHeight;
    const prevZoom = zoomRef.current;
    const px = cx ?? W / 2;
    const py = cy ?? H / 2;

    let nextTx = nextZoom <= 1 ? 0 : px - ((px - txRef.current) * nextZoom) / prevZoom;
    let nextTy = nextZoom <= 1 ? 0 : py - ((py - tyRef.current) * nextZoom) / prevZoom;
    nextTx = Math.min(0, Math.max(W - W * nextZoom, nextTx));
    nextTy = Math.min(0, Math.max(H - H * nextZoom, nextTy));

    zoomRef.current = nextZoom;
    txRef.current = nextTx;
    tyRef.current = nextTy;

    stage.style.transform =
      nextZoom <= 1 ? '' : `translate(${nextTx}px, ${nextTy}px) scale(${nextZoom})`;
    setZoomLevel(nextZoom);
  }, []);

  // FLIP entrance animation from clicked thumbnail rect to viewport
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;

    let done = false;
    const finishOpen = () => {
      if (done) return;
      done = true;
      setIsReady(true);
      closeBtnRef.current?.focus({ preventScroll: true });
    };

    if (!originRect || prefersReducedMotion() || typeof view.animate !== 'function') {
      const raf = requestAnimationFrame(finishOpen);
      return () => cancelAnimationFrame(raf);
    }

    const full = { l: 0, t: 0, w: window.innerWidth, h: window.innerHeight };
    const anim = view.animate(
      [
        {
          left: `${originRect.left}px`,
          top: `${originRect.top}px`,
          width: `${originRect.width}px`,
          height: `${originRect.height}px`,
          borderRadius: '14px',
        },
        {
          left: `${full.l}px`,
          top: `${full.t}px`,
          width: `${full.w}px`,
          height: `${full.h}px`,
          borderRadius: '0px',
        },
      ],
      { duration: 360, easing: 'cubic-bezier(.2,.8,.2,1)' }
    );
    // Ensure lightbox controls always appear even if Web Animations finishes early or is interrupted.
    const fallbackTimer = window.setTimeout(finishOpen, 200);
    anim.onfinish = finishOpen;
    return () => {
      window.clearTimeout(fallbackTimer);
      anim.cancel();
    };
  }, [originRect]);

  const handleClose = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    setIsReady(false);
    applyZoom(1);

    const view = viewRef.current;
    const scrim = scrimRef.current;
    const root = rootRef.current;

    if (view) view.style.transform = '';
    if (root) root.style.removeProperty('--so');
    if (scrim) scrim.style.opacity = '0';

    if (!view || !originRect || prefersReducedMotion() || typeof view.animate !== 'function') {
      onClose();
      return;
    }

    const full = { l: 0, t: 0, w: window.innerWidth, h: window.innerHeight };
    const anim = view.animate(
      [
        {
          left: `${full.l}px`,
          top: `${full.t}px`,
          width: `${full.w}px`,
          height: `${full.h}px`,
          borderRadius: '0px',
        },
        {
          left: `${originRect.left}px`,
          top: `${originRect.top}px`,
          width: `${originRect.width}px`,
          height: `${originRect.height}px`,
          borderRadius: '14px',
        },
      ],
      { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' }
    );
    anim.onfinish = () => onClose();
  }, [applyZoom, onClose, originRect]);

  const go = useCallback(
    (delta: number) => {
      if (images.length <= 1) return;
      applyZoom(1);
      setDownloadError(null);
      setCurrentIndex((prev) => (prev + delta + images.length) % images.length);
      const stage = stageRef.current;
      if (stage && !prefersReducedMotion() && typeof stage.animate === 'function') {
        stage.animate(
          [
            { transform: `translateX(${delta * 40}px)`, opacity: 0.25 },
            { transform: 'none', opacity: 1 },
          ],
          { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' }
        );
      }
    },
    [applyZoom, images.length]
  );

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        go(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        go(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [go, handleClose]);

  // Wheel zoom (non-passive)
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const stage = stageRef.current;
      stage?.classList.add('now');
      const r = view.getBoundingClientRect();
      const nextZoom = Math.max(1, Math.min(3, zoomRef.current * (e.deltaY < 0 ? 1.12 : 0.89)));
      applyZoom(nextZoom, e.clientX - r.left, e.clientY - r.top);
    };
    view.addEventListener('wheel', onWheel, { passive: false });
    return () => view.removeEventListener('wheel', onWheel);
  }, [applyZoom]);

  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    const view = viewRef.current;
    const stage = stageRef.current;
    if (!view || !stage) return;
    stage.classList.remove('now');
    const r = view.getBoundingClientRect();
    applyZoom(zoomRef.current > 1 ? 1 : 2, e.clientX - r.left, e.clientY - r.top);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    dragRef.current = {
      mode: 'wait',
      sx: e.clientX,
      sy: e.clientY,
      ox: txRef.current,
      oy: tyRef.current,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag.mode) return;
    const view = viewRef.current;
    const stage = stageRef.current;
    const root = rootRef.current;
    if (!view || !stage || !root) return;

    const dx = e.clientX - drag.sx;
    const dy = e.clientY - drag.sy;

    if (drag.mode === 'wait' && Math.hypot(dx, dy) > 6) {
      drag.mode =
        zoomRef.current > 1 ? 'pan' : Math.abs(dy) > Math.abs(dx) ? 'down' : 'side';
    }

    if (drag.mode === 'pan') {
      stage.classList.add('now');
      const W = view.clientWidth;
      const H = view.clientHeight;
      txRef.current = Math.min(0, Math.max(W - W * zoomRef.current, drag.ox + dx));
      tyRef.current = Math.min(0, Math.max(H - H * zoomRef.current, drag.oy + dy));
      stage.style.transform = `translate(${txRef.current}px, ${tyRef.current}px) scale(${zoomRef.current})`;
    } else if (drag.mode === 'down') {
      const d = Math.max(0, dy);
      view.style.transform = `translateY(${d}px) scale(${1 - d / 1600})`;
      root.style.setProperty('--so', Math.max(0.2, 1 - d / 300).toFixed(2));
    } else if (drag.mode === 'side' && images.length > 1) {
      stage.classList.add('now');
      stage.style.transform = `translateX(${dx * 0.5}px)`;
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag.mode) return;
    const mode = drag.mode;
    const dx = e.clientX - drag.sx;
    const dy = e.clientY - drag.sy;
    drag.mode = '';

    const view = viewRef.current;
    const stage = stageRef.current;
    const root = rootRef.current;
    stage?.classList.remove('now');

    if (mode === 'down' && view && root) {
      if (dy > 110) {
        handleClose();
        return;
      }
      view.style.transition = 'transform .4s cubic-bezier(.34,1.4,.64,1)';
      view.style.transform = '';
      root.style.removeProperty('--so');
      setTimeout(() => {
        if (viewRef.current) viewRef.current.style.transition = '';
      }, 420);
    } else if (mode === 'side' && stage) {
      stage.style.transform = '';
      if (Math.abs(dx) > 70 && images.length > 1) {
        go(dx < 0 ? 1 : -1);
      }
    }
  };

  const handleDownload = async () => {
    if (!currentItem || downloading) return;
    setDownloading(true);
    setDownloadError(null);
    try {
      await downloadAuthorizedFile(currentItem.downloadUrl, currentItem.originalFilename);
    } catch {
      setDownloadError('Không thể tải ảnh xuống. Vui lòng thử lại.');
    } finally {
      setDownloading(false);
    }
  };

  if (!currentItem) return null;

  const dimensionsLabel =
    currentItem.width && currentItem.height
      ? `${currentItem.width} × ${currentItem.height} · ${formatFileSize(currentItem.sizeBytes)}`
      : formatFileSize(currentItem.sizeBytes);

  return (
    <div
      ref={rootRef}
      className={`ux u061-portal is-open ${isReady ? 'is-ready' : ''} ${zoomLevel > 1 ? 'is-zoom' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={`Xem ảnh ${currentItem.originalFilename}`}
    >
      <div ref={scrimRef} className="u061-scrim" onClick={handleClose} aria-hidden="true" />

      <div
        ref={viewRef}
        className="u061-view"
        onDoubleClick={handleDoubleClick}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
      >
        <div ref={stageRef} className="u061-stage">
          {resolvedSrc ? (
            <img
              src={resolvedSrc}
              alt={currentItem.originalFilename}
              className="u061-photo"
              draggable={false}
            />
          ) : (
            <div className="u061-loading">Đang tải ảnh...</div>
          )}
        </div>
      </div>

      <div className="u061-ui">
        <span className="u061-zoom">{zoomLevel.toFixed(1).replace(/\.0$/, '')}× zoom</span>

        <div className="u061-top-actions">
          <button
            type="button"
            className="u061-action-btn"
            onClick={() => void handleDownload()}
            disabled={downloading}
            aria-label="Tải ảnh xuống"
            title="Tải ảnh xuống"
          >
            <Download size={16} />
            <span>{downloading ? 'Đang tải...' : 'Tải xuống'}</span>
          </button>
          <button
            ref={closeBtnRef}
            type="button"
            className="u061-x"
            onClick={handleClose}
            aria-label="Đóng trình xem ảnh"
            title="Đóng (Esc)"
          >
            <X size={18} />
          </button>
        </div>

        {images.length > 1 && (
          <>
            <button
              type="button"
              className="u061-nav prev"
              onClick={() => go(-1)}
              aria-label="Ảnh trước"
              title="Ảnh trước (←)"
            >
              <ChevronLeft size={22} />
            </button>
            <button
              type="button"
              className="u061-nav next"
              onClick={() => go(1)}
              aria-label="Ảnh tiếp theo"
              title="Ảnh tiếp theo (→)"
            >
              <ChevronRight size={22} />
            </button>
          </>
        )}

        {downloadError && (
          <div className="u061-error" role="alert">
            {downloadError}
          </div>
        )}

        <div className="u061-cap" aria-live="polite">
          <span className="u061-cap-meta">
            <b>{currentItem.originalFilename}</b>
            <small>{dimensionsLabel}</small>
          </span>
          <em>
            {currentIndex + 1} / {images.length}
          </em>
        </div>
      </div>
    </div>
  );
}
