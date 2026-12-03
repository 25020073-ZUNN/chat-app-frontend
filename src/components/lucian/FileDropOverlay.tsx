/* Lucian UX/UI Prompt #032 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#032 */

import './FileDropOverlay.css';

interface FileDropOverlayProps {
  visible: boolean;
}

export function FileDropOverlay({ visible }: FileDropOverlayProps) {
  if (!visible) return null;

  return (
    <div className="u032-backdrop" aria-live="polite">
      <div className="ux u032 is-over">
        <div className="u032-zone">
          <svg className="u032-dash" aria-hidden="true">
            <rect width="100%" height="100%" rx="21" />
          </svg>
          <span className="u032-orb" aria-hidden="true">
            <svg viewBox="0 0 28 28">
              <path d="M8.5 20.5H7a5 5 0 0 1-.6-10 7 7 0 0 1 13.4-1.6A5.5 5.5 0 0 1 21 20.5h-1.5M14 13v10M10.5 16.5L14 13l3.5 3.5" />
            </svg>
          </span>
          <b>
            Thả tệp hoặc ảnh để <em>tải lên</em>
          </b>
          <small>PDF, Office, TXT, CSV, ZIP (tối đa 20 MB) · Ảnh (tối đa 10 MB)</small>
        </div>
      </div>
    </div>
  );
}
