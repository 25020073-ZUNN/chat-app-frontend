// Lucian UX/UI Prompt #069 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#069
import React, { useEffect, useMemo, useRef, useState } from 'react';
import './AvatarCropEditor.css';

interface AvatarCropEditorProps {
  file: File;
  initials: string;
  currentAvatarBlobUrl?: string | null;
  saving?: boolean;
  error?: string | null;
  onSelectAnother: () => void;
  onCancel: () => void;
  onSave: (croppedBlob: Blob) => Promise<void>;
}

const CROP_BOX = 280;
const CIRCLE_SIZE = 240;
const EXPORT_SIZE = 512;

function clampOffset(val: number, zoom: number): number {
  const limit = (CROP_BOX * zoom - CIRCLE_SIZE) / 2;
  return Math.max(-limit, Math.min(limit, val));
}

async function renderCroppedBlob(
  image: HTMLImageElement,
  x: number,
  y: number,
  zoom: number,
  rotationDeg: number
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = EXPORT_SIZE;
  canvas.height = EXPORT_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Trình duyệt không hỗ trợ xử lý ảnh.');
  }

  const ratio = EXPORT_SIZE / CIRCLE_SIZE;
  const natW = image.naturalWidth || CROP_BOX;
  const natH = image.naturalHeight || CROP_BOX;
  const coverScale = Math.max(CROP_BOX / natW, CROP_BOX / natH);
  const drawW = natW * coverScale * ratio;
  const drawH = natH * coverScale * ratio;

  ctx.save();
  ctx.translate(EXPORT_SIZE / 2 + x * ratio, EXPORT_SIZE / 2 + y * ratio);
  ctx.rotate((rotationDeg * Math.PI) / 180);
  ctx.scale(zoom, zoom);
  ctx.drawImage(image, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Không thể xuất ảnh đã cắt.'));
      },
      'image/png',
      0.92
    );
  });
}

export function AvatarCropEditor({
  file,
  initials,
  currentAvatarBlobUrl,
  saving = false,
  error = null,
  onSelectAnother,
  onCancel,
  onSave,
}: AvatarCropEditorProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const cropRef = useRef<HTMLDivElement>(null);
  const meRef = useRef<HTMLSpanElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const wheelTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const previewUrl = useMemo(() => URL.createObjectURL(file), [file]);
  const [x, setX] = useState(0);
  const [y, setY] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [instant, setInstant] = useState(false);
  const [savedOk, setSavedOk] = useState(false);

  const dragStartRef = useRef({ sx: 0, sy: 0, ox: 0, oy: 0 });

  useEffect(() => {
    return () => {
      URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    const cropEl = cropRef.current;
    if (!cropEl) return;

    function handleWheel(e: WheelEvent) {
      e.preventDefault();
      setInstant(true);
      setZoom((prevZoom) => {
        const nextZoom = Math.max(1, Math.min(3, prevZoom * (e.deltaY < 0 ? 1.06 : 0.94)));
        setX((prevX) => clampOffset(prevX, nextZoom));
        setY((prevY) => clampOffset(prevY, nextZoom));
        return nextZoom;
      });
      if (wheelTimerRef.current) clearTimeout(wheelTimerRef.current);
      wheelTimerRef.current = setTimeout(() => setInstant(false), 120);
    }

    cropEl.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      cropEl.removeEventListener('wheel', handleWheel);
      if (wheelTimerRef.current) clearTimeout(wheelTimerRef.current);
    };
  }, []);

  const transformCss = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${rotation}deg) scale(${zoom.toFixed(3)})`;
  const zoomPercent = Math.round(zoom * 100);
  const trackFill = `${(((zoom - 1) / 2) * 100).toFixed(1)}%`;

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || saving) return;
    dragStartRef.current = { sx: e.clientX, sy: e.clientY, ox: x, oy: y };
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragging || !cropRef.current) return;
    const rect = cropRef.current.getBoundingClientRect();
    const k = rect.width > 0 ? cropRef.current.offsetWidth / rect.width : 1;
    const { sx, sy, ox, oy } = dragStartRef.current;
    setX(clampOffset(ox + (e.clientX - sx) * k, zoom));
    setY(clampOffset(oy + (e.clientY - sy) * k, zoom));
  }

  function handlePointerUp() {
    setDragging(false);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (saving) return;
    const step = e.shiftKey ? 20 : 6;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setX((v) => clampOffset(v + step, zoom));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setX((v) => clampOffset(v - step, zoom));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setY((v) => clampOffset(v + step, zoom));
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setY((v) => clampOffset(v - step, zoom));
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      const next = Math.min(3, zoom + 0.1);
      setZoom(next);
      setX((v) => clampOffset(v, next));
      setY((v) => clampOffset(v, next));
    } else if (e.key === '-') {
      e.preventDefault();
      const next = Math.max(1, zoom - 0.1);
      setZoom(next);
      setX((v) => clampOffset(v, next));
      setY((v) => clampOffset(v, next));
    }
  }

  async function handleSaveClick() {
    if (saving || !imgRef.current) return;
    const blob = await renderCroppedBlob(imgRef.current, x, y, zoom, rotation);

    // Optional fly-up animation matching #069 when motion is allowed
    const root = rootRef.current;
    const crop = cropRef.current;
    const me = meRef.current;
    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!reducedMotion && root && crop && me && previewUrl && typeof Element.prototype.animate === 'function') {
      const fly = document.createElement('div');
      fly.className = 'u069-fly';
      fly.style.left = '0';
      fly.style.top = '0';
      fly.style.transformOrigin = '0 0';
      const inner = document.createElement('div');
      inner.className = 'u069-img';
      inner.style.transform = transformCss;
      const flyImg = document.createElement('img');
      flyImg.src = previewUrl;
      inner.appendChild(flyImg);
      fly.appendChild(inner);
      root.appendChild(fly);

      const fx = crop.offsetLeft + 20;
      const fy = crop.offsetTop + 20;
      const parentLeft = (me.offsetParent as HTMLElement | null)?.offsetLeft ?? 0;
      const parentTop = (me.offsetParent as HTMLElement | null)?.offsetTop ?? 0;
      const tx = parentLeft + me.offsetLeft;
      const ty = parentTop + me.offsetTop;
      const k = 52 / CIRCLE_SIZE;
      const anim = fly.animate(
        [
          { transform: `translate(${fx}px,${fy}px) scale(1)` },
          { transform: `translate(${tx}px,${ty}px) scale(${k})` },
        ],
        { duration: 480, easing: 'cubic-bezier(.6,0,.2,1)', fill: 'forwards' }
      );
      anim.onfinish = () => fly.remove();
    }

    await onSave(blob);
    setSavedOk(true);
  }

  return (
    <div ref={rootRef} className="ux u069">
      <div className="u069-top">
        <span ref={meRef} className="u069-me" aria-hidden="true">
          {currentAvatarBlobUrl ? <img src={currentAvatarBlobUrl} alt="" /> : initials}
        </span>
        <span>
          <b>Chỉnh sửa ảnh đại diện</b>
          <small>Kéo ảnh và phóng to cho vừa khung tròn</small>
        </span>
      </div>

      <div
        ref={cropRef}
        className={`u069-crop${dragging ? ' drag' : ''}${instant ? ' now' : ''}${saving ? ' busy' : ''}`}
        tabIndex={0}
        role="application"
        aria-roledescription="trình cắt ảnh"
        aria-label="Điều chỉnh vị trí ảnh đại diện. Dùng phím mũi tên để di chuyển và +/- để phóng to thu nhỏ"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={handleKeyDown}
      >
        <div className="u069-img" style={{ transform: transformCss }} aria-hidden="true">
          {previewUrl && <img ref={imgRef} src={previewUrl} alt="Xem trước ảnh đại diện" />}
        </div>
        <span className="u069-shade" aria-hidden="true" />
        <span className="u069-grid" aria-hidden="true" />
        <span className="u069-ring" aria-hidden="true" />
        <span className="u069-up" aria-hidden="true">
          Đang tải ảnh lên...
        </span>
      </div>

      <div className="u069-tools">
        <svg viewBox="0 0 18 18" aria-hidden="true">
          <circle cx="8" cy="8" r="5" />
          <path d="M12 12l4 4M6 8h4" />
        </svg>
        <input
          className="u069-z"
          type="range"
          min={100}
          max={300}
          value={zoomPercent}
          style={{ '--f': trackFill } as React.CSSProperties}
          aria-label="Phóng to thu nhỏ"
          aria-valuetext={`${zoomPercent}%`}
          disabled={saving}
          onChange={(e) => {
            setInstant(true);
            const next = Number(e.target.value) / 100;
            setZoom(next);
            setX((v) => clampOffset(v, next));
            setY((v) => clampOffset(v, next));
          }}
          onPointerUp={() => setInstant(false)}
          onBlur={() => setInstant(false)}
        />
        <svg viewBox="0 0 18 18" aria-hidden="true">
          <circle cx="8" cy="8" r="5" />
          <path d="M12 12l4 4M6 8h4M8 6v4" />
        </svg>
        <button
          className="u069-rot"
          type="button"
          aria-label="Xoay 90 độ"
          title="Xoay 90°"
          disabled={saving}
          onClick={() => setRotation((r) => r + 90)}
        >
          <svg viewBox="0 0 18 18">
            <path d="M14.5 9A5.5 5.5 0 1 1 9 3.5h3M10.5 1.5L12.5 3.5 10.5 5.5" />
          </svg>
        </button>
      </div>

      {error && (
        <div className="u069-err" role="alert">
          {error}
        </div>
      )}

      <div className="u069-acts">
        <button
          className="u069-b ghost"
          type="button"
          disabled={saving}
          onClick={onSelectAnother}
        >
          Chọn ảnh khác
        </button>
        <button className="u069-b ghost" type="button" disabled={saving} onClick={onCancel}>
          Hủy
        </button>
        <button
          className={`u069-b main${savedOk ? ' ok' : ''}`}
          type="button"
          disabled={saving}
          onClick={() => void handleSaveClick()}
        >
          {saving ? 'Đang lưu...' : savedOk ? 'Đã lưu' : 'Lưu ảnh'}
        </button>
      </div>
    </div>
  );
}
