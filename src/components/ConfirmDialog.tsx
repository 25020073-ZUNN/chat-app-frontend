import { useEffect, type ReactNode } from 'react';
import { AlertCircle, AlertTriangle, X } from 'lucide-react';

interface ConfirmDialogProps {
  titleId: string;
  title: string;
  description: ReactNode;
  previewText?: string;
  confirmLabel: string;
  loadingLabel: string;
  loading: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDialog({
  titleId,
  title,
  description,
  previewText,
  confirmLabel,
  loadingLabel,
  loading,
  error,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !loading) {
        onCancel();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [loading, onCancel]);

  return (
    <div
      className="modal-overlay"
      onClick={() => {
        if (!loading) onCancel();
      }}
    >
      <div
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="modal-head">
          <div className="modal-head-main">
            <span className="modal-icon-badge danger" aria-hidden="true">
              <AlertTriangle size={18} />
            </span>
            <h3 id={titleId} className="modal-title">
              {title}
            </h3>
          </div>
          <button
            className="icon-btn"
            type="button"
            onClick={onCancel}
            disabled={loading}
            aria-label="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        <p className="modal-desc">{description}</p>

        {previewText && (
          <div className="delete-preview-box">
            <p>{previewText}</p>
          </div>
        )}

        {error && (
          <div className="alert-box error" role="alert">
            <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>{error}</span>
          </div>
        )}

        <div className="modal-actions">
          <button type="button" className="secondary-btn" onClick={onCancel} disabled={loading}>
            Hủy
          </button>
          <button type="button" className="danger-btn" onClick={onConfirm} disabled={loading}>
            {loading ? loadingLabel : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
