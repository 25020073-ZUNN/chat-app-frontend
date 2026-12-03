/* Lucian UX/UI Prompt #075 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#075 */

import type { CSSProperties } from 'react';
import { useState } from 'react';
import type { AttachmentResponse } from '../../types/chat';
import { formatFileSize, getFileBadgeInfo } from '../../utils/fileFormat';
import './UploadProgressPanel.css';

export interface PendingFileItem {
  localId: string;
  file: File;
  progress: number;
  status: 'uploading' | 'ready' | 'error';
  attachment?: AttachmentResponse;
  error?: string;
}

interface UploadProgressPanelProps {
  items: PendingFileItem[];
  onRetry: (localId: string) => void;
  onRemove: (localId: string) => void;
}

export function UploadProgressPanel({ items, onRetry, onRemove }: UploadProgressPanelProps) {
  const [folded, setFolded] = useState(false);

  if (items.length === 0) return null;

  let totalBytes = 0;
  let uploadedBytes = 0;
  let uploadingCount = 0;
  let readyCount = 0;
  let errorCount = 0;

  for (const item of items) {
    const size = Math.max(1, item.file.size);
    const ratio = item.status === 'ready' ? 1 : Math.max(0, Math.min(1, item.progress / 100));
    totalBytes += size;
    uploadedBytes += size * ratio;
    if (item.status === 'uploading') uploadingCount += 1;
    else if (item.status === 'ready') readyCount += 1;
    else errorCount += 1;
  }

  const overallRatio = totalBytes > 0 ? uploadedBytes / totalBytes : 0;
  const overallPercent = Math.round(overallRatio * 100);
  const allDone = readyCount === items.length && items.length > 0;

  let heading = `Đã sẵn sàng ${readyCount} tệp`;
  let subtitle = `Tổng ${formatFileSize(totalBytes)}`;

  if (uploadingCount > 0) {
    heading = `Đang tải lên ${uploadingCount} tệp`;
    subtitle = `${overallPercent}% · ${formatFileSize(totalBytes)}`;
  } else if (errorCount > 0) {
    heading = `${errorCount} tệp tải lên thất bại`;
    subtitle = 'Nhấn thử lại hoặc xóa tệp lỗi';
  }

  return (
    <div
      className={`ux u075 is-on ${allDone ? 'is-done' : ''} ${
        errorCount > 0 && uploadingCount === 0 ? 'has-error' : ''
      } ${folded ? 'is-fold' : ''}`}
    >
      <section className="u075-pan" aria-label="Danh sách tệp đính kèm">
        <button
          className="u075-hd"
          type="button"
          aria-expanded={!folded}
          onClick={() => setFolded((prev) => !prev)}
        >
          <span
            className="u075-ring"
            aria-hidden="true"
            style={{ '--p': overallRatio.toFixed(3) } as CSSProperties}
          >
            <svg viewBox="0 0 38 38">
              <circle className="t" cx="19" cy="19" r="16" />
              <circle className="p" cx="19" cy="19" r="16" pathLength={100} />
            </svg>
            <i>
              <svg viewBox="0 0 18 18">
                <path d="M4 9.4l3.2 3.2L14 5.6" />
              </svg>
            </i>
          </span>
          <span className="u075-ht" aria-live="polite">
            <b>{heading}</b>
            <small>{subtitle}</small>
          </span>
          <svg className="u075-chev" viewBox="0 0 18 18" aria-hidden="true">
            <path d="M5 7l4 4 4-4" />
          </svg>
        </button>

        <div className="u075-body">
          <ul>
            {items.map((item) => {
              const badge = getFileBadgeInfo(item.file.name);
              const ratio =
                item.status === 'ready' ? 1 : Math.max(0, Math.min(1, item.progress / 100));
              const statusClass =
                item.status === 'ready' ? 'ok' : item.status === 'error' ? 'bad' : '';
              const statusText =
                item.status === 'error'
                  ? 'Thất bại'
                  : item.status === 'ready'
                    ? formatFileSize(item.file.size)
                    : `${Math.round(ratio * 100)}%`;

              return (
                <li key={item.localId} className={`u075-f ${statusClass}`}>
                  <span
                    className="u075-ic"
                    style={{ '--c': badge.color } as CSSProperties}
                    aria-hidden="true"
                  >
                    {badge.label}
                  </span>
                  <span className="u075-fx">
                    <b>
                      <span title={item.file.name}>{item.file.name}</span>
                      <small>{statusText}</small>
                    </b>
                    {item.status === 'error' && item.error && (
                      <p className="u075-err" role="alert">
                        {item.error}
                      </p>
                    )}
                    <span
                      className="u075-bar"
                      role="progressbar"
                      aria-label={`Tiến trình ${item.file.name}`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(ratio * 100)}
                      style={{ '--p': ratio.toFixed(3) } as CSSProperties}
                    >
                      <i />
                    </span>
                  </span>
                  <span className="u075-actions">
                    {item.status === 'error' ? (
                      <button
                        type="button"
                        className="u075-retry"
                        onClick={() => onRetry(item.localId)}
                        aria-label={`Thử tải lại ${item.file.name}`}
                        title="Thử tải lại"
                      >
                        <svg viewBox="0 0 16 16" aria-hidden="true">
                          <path d="M13 8a5 5 0 1 1-1.5-3.6M13 2.5v2.5h-2.5" />
                        </svg>
                      </button>
                    ) : (
                      <span className="u075-st" aria-hidden="true">
                        <svg viewBox="0 0 18 18">
                          <path d="M4 9.4l3.2 3.2L14 5.6" />
                        </svg>
                      </span>
                    )}
                    <button
                      type="button"
                      className="u075-remove"
                      onClick={() => onRemove(item.localId)}
                      aria-label={`Xóa tệp ${item.file.name}`}
                      title="Xóa tệp"
                    >
                      <svg viewBox="0 0 16 16" aria-hidden="true">
                        <path d="M4 4l8 8M12 4l-8 8" />
                      </svg>
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </section>
    </div>
  );
}
