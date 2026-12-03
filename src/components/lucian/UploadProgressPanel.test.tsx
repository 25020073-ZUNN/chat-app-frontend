import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { formatFileSize, getFileBadgeInfo } from '../../utils/fileFormat';
import { UploadProgressPanel, type PendingFileItem } from './UploadProgressPanel';

function makeFile(name: string, sizeBytes: number, type = 'application/pdf'): File {
  const file = new File(['x'], name, { type });
  Object.defineProperty(file, 'size', { value: sizeBytes });
  return file;
}

describe('UploadProgressPanel (#075) and file helpers (#032)', () => {
  it('formats file sizes and resolves badges cleanly', () => {
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(2048)).toBe('2 KB');
    expect(formatFileSize(3.5 * 1024 * 1024)).toBe('3.5 MB');
    expect(getFileBadgeInfo('report.pdf').label).toBe('PDF');
    expect(getFileBadgeInfo('sheet.xlsx').label).toBe('XLS');
    expect(getFileBadgeInfo('archive.zip').label).toBe('ZIP');
  });

  it('shows progress, retry on failure, remove action, and toggles collapse', () => {
    const onRetry = vi.fn();
    const onRemove = vi.fn();
    const items: PendingFileItem[] = [
      {
        localId: 'f1',
        file: makeFile('proposal.pdf', 2 * 1024 * 1024),
        progress: 100,
        status: 'ready',
      },
      {
        localId: 'f2',
        file: makeFile('budget.xlsx', 1024 * 1024),
        progress: 40,
        status: 'error',
        error: 'Mất kết nối mạng khi tải tệp lên.',
      },
    ];

    render(<UploadProgressPanel items={items} onRetry={onRetry} onRemove={onRemove} />);

    expect(screen.getByText('1 tệp tải lên thất bại')).toBeTruthy();
    expect(screen.getByText('proposal.pdf')).toBeTruthy();
    expect(screen.getByText('Mất kết nối mạng khi tải tệp lên.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Thử tải lại budget.xlsx' }));
    expect(onRetry).toHaveBeenCalledWith('f2');

    fireEvent.click(screen.getByRole('button', { name: 'Xóa tệp proposal.pdf' }));
    expect(onRemove).toHaveBeenCalledWith('f1');

    const headerBtn = screen.getByRole('button', { name: /1 tệp tải lên thất bại/i });
    expect(headerBtn.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(headerBtn);
    expect(headerBtn.getAttribute('aria-expanded')).toBe('false');
  });
});
