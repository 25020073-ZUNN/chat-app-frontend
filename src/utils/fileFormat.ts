export interface FileBadgeInfo {
  label: string;
  typeLabel: string;
  color: string;
}

const FILE_BADGES: Record<string, FileBadgeInfo> = {
  pdf: { label: 'PDF', typeLabel: 'Tài liệu PDF', color: 'linear-gradient(140deg, #ef4444, #dc2626)' },
  doc: { label: 'DOC', typeLabel: 'Tài liệu Word', color: 'linear-gradient(140deg, #3b82f6, #1d4ed8)' },
  docx: { label: 'DOC', typeLabel: 'Tài liệu Word', color: 'linear-gradient(140deg, #3b82f6, #1d4ed8)' },
  xls: { label: 'XLS', typeLabel: 'Bảng tính Excel', color: 'linear-gradient(140deg, #10b981, #047857)' },
  xlsx: { label: 'XLS', typeLabel: 'Bảng tính Excel', color: 'linear-gradient(140deg, #10b981, #047857)' },
  ppt: { label: 'PPT', typeLabel: 'Trình chiếu PowerPoint', color: 'linear-gradient(140deg, #f97316, #c2410c)' },
  pptx: { label: 'PPT', typeLabel: 'Trình chiếu PowerPoint', color: 'linear-gradient(140deg, #f97316, #c2410c)' },
  zip: { label: 'ZIP', typeLabel: 'Tệp nén ZIP', color: 'linear-gradient(140deg, #f59e0b, #b45309)' },
  txt: { label: 'TXT', typeLabel: 'Văn bản thuần', color: 'linear-gradient(140deg, #64748b, #475569)' },
  csv: { label: 'CSV', typeLabel: 'Dữ liệu CSV', color: 'linear-gradient(140deg, #14b8a6, #0f766e)' },
  md: { label: 'MD', typeLabel: 'Markdown', color: 'linear-gradient(140deg, #6366f1, #4338ca)' },
  json: { label: 'JSON', typeLabel: 'Dữ liệu JSON', color: 'linear-gradient(140deg, #8b5cf6, #6d28d9)' },
};

export function getFileExtension(filename: string): string {
  const idx = filename.lastIndexOf('.');
  if (idx <= 0 || idx === filename.length - 1) return '';
  return filename.slice(idx + 1).toLowerCase();
}

export function getFileBadgeInfo(filename: string): FileBadgeInfo {
  const ext = getFileExtension(filename);
  if (ext && FILE_BADGES[ext]) {
    return FILE_BADGES[ext];
  }
  return {
    label: (ext.slice(0, 4) || 'FILE').toUpperCase(),
    typeLabel: ext ? `Tệp ${ext.toUpperCase()}` : 'Tệp đính kèm',
    color: 'linear-gradient(140deg, #0f766e, #115e59)',
  };
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  if (bytes >= 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${bytes} B`;
}
