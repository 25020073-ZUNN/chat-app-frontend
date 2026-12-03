import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { AttachmentResponse } from '../../types/chat';
import { ImageLightbox } from './ImageLightbox';

const downloadSpy = vi.fn().mockResolvedValue(undefined);

vi.mock('../../api/media', () => ({
  downloadAuthorizedFile: (...args: unknown[]) => downloadSpy(...args),
}));

vi.mock('../../hooks/useAuthorizedMedia', () => ({
  useAuthorizedMedia: (url: string | null | undefined) => (url ? `blob:mock-${url}` : null),
}));

const sampleImages: AttachmentResponse[] = [
  {
    id: 1,
    kind: 'IMAGE',
    originalFilename: 'sunset.jpg',
    contentType: 'image/jpeg',
    sizeBytes: 102400,
    width: 1200,
    height: 800,
    url: '/api/attachments/1',
    downloadUrl: '/api/attachments/1/download',
    createdAt: '2026-12-03T10:00:00',
  },
  {
    id: 2,
    kind: 'IMAGE',
    originalFilename: 'mountain.png',
    contentType: 'image/png',
    sizeBytes: 204800,
    width: 1600,
    height: 900,
    url: '/api/attachments/2',
    downloadUrl: '/api/attachments/2/download',
    createdAt: '2026-12-03T10:01:00',
  },
];

describe('ImageLightbox (#061)', () => {
  it('renders selected image, navigates with keyboard, downloads, and closes on Escape', () => {
    const onClose = vi.fn();

    render(
      <ImageLightbox
        images={sampleImages}
        initialIndex={0}
        originRect={null}
        onClose={onClose}
      />
    );

    expect(screen.getByAltText('sunset.jpg').getAttribute('src')).toBe(
      'blob:mock-/api/attachments/1'
    );
    expect(screen.getByText('1 / 2')).toBeTruthy();

    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByAltText('mountain.png').getAttribute('src')).toBe(
      'blob:mock-/api/attachments/2'
    );
    expect(screen.getByText('2 / 2')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Tải ảnh xuống' }));
    expect(downloadSpy).toHaveBeenCalledWith('/api/attachments/2/download', 'mountain.png');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
