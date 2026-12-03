import type { AttachmentResponse, UserProfile } from '../types/chat';
import {
  API_BASE_URL,
  apiFetch,
  clearAuthSession,
  getStoredToken,
  UNAUTHORIZED_EVENT,
} from './client';

const MAX_BLOB_CACHE_ENTRIES = 200;
const blobUrlCache = new Map<string, string>();
const inFlightRequests = new Map<string, Promise<string | null>>();

function setCachedBlobUrl(endpoint: string, objectUrl: string): void {
  const existing = blobUrlCache.get(endpoint);
  if (existing && existing !== objectUrl) {
    URL.revokeObjectURL(existing);
    blobUrlCache.delete(endpoint);
  }
  blobUrlCache.set(endpoint, objectUrl);

  while (blobUrlCache.size > MAX_BLOB_CACHE_ENTRIES) {
    const oldestKey = blobUrlCache.keys().next().value;
    if (oldestKey === undefined) break;
    const oldestUrl = blobUrlCache.get(oldestKey);
    if (oldestUrl) {
      URL.revokeObjectURL(oldestUrl);
    }
    blobUrlCache.delete(oldestKey);
  }
}

export function resolveApiUrl(endpoint: string): string {
  if (/^(https?:|blob:|data:)/i.test(endpoint)) {
    return endpoint;
  }
  return API_BASE_URL ? `${API_BASE_URL}${endpoint}` : endpoint;
}

export function getCachedMediaUrl(endpoint: string | null | undefined): string | null {
  if (!endpoint) return null;
  if (/^(blob:|data:)/i.test(endpoint)) return endpoint;
  const cached = blobUrlCache.get(endpoint);
  if (!cached) return null;
  // Refresh LRU order on read.
  blobUrlCache.delete(endpoint);
  blobUrlCache.set(endpoint, cached);
  return cached;
}

export async function fetchAuthorizedBlobUrl(endpoint: string): Promise<string | null> {
  if (!endpoint) return null;
  if (/^(blob:|data:)/i.test(endpoint)) return endpoint;

  const cached = getCachedMediaUrl(endpoint);
  if (cached) return cached;

  const existing = inFlightRequests.get(endpoint);
  if (existing) return existing;

  const token = getStoredToken();
  const headers = new Headers();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const request = fetch(resolveApiUrl(endpoint), { headers })
    .then(async (response) => {
      if (!response.ok) return null;
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      setCachedBlobUrl(endpoint, objectUrl);
      return objectUrl;
    })
    .catch(() => null)
    .finally(() => {
      inFlightRequests.delete(endpoint);
    });

  inFlightRequests.set(endpoint, request);
  return request;
}

export function clearAuthorizedMediaCache(): void {
  blobUrlCache.forEach((objectUrl) => {
    URL.revokeObjectURL(objectUrl);
  });
  blobUrlCache.clear();
  inFlightRequests.clear();
}

export async function uploadUserAvatar(file: Blob | File, filename = 'avatar.png'): Promise<UserProfile> {
  const formData = new FormData();
  formData.append('file', file, file instanceof File ? file.name : filename);
  return apiFetch<UserProfile>('/api/users/me/avatar', {
    method: 'POST',
    body: formData,
  });
}

export async function deleteUserAvatar(): Promise<UserProfile> {
  return apiFetch<UserProfile>('/api/users/me/avatar', {
    method: 'DELETE',
  });
}

export function uploadAttachment(
  conversationId: number,
  file: File,
  onProgress?: (percent: number) => void
): Promise<AttachmentResponse> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const formData = new FormData();
    formData.append('conversationId', String(conversationId));
    formData.append('file', file, file.name);

    xhr.open('POST', resolveApiUrl('/api/attachments/upload'), true);
    const token = getStoredToken();
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        const pct = Math.min(99, Math.round((event.loaded / event.total) * 100));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      if (xhr.status === 401) {
        clearAuthSession();
        window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT));
        reject(new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'));
        return;
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          onProgress?.(100);
          const parsed = JSON.parse(xhr.responseText) as AttachmentResponse;
          resolve(parsed);
        } catch {
          reject(new Error('Không thể đọc phản hồi tải lên từ máy chủ.'));
        }
        return;
      }

      let message = 'Không thể tải tệp lên. Vui lòng thử lại.';
      try {
        const errBody = JSON.parse(xhr.responseText) as { message?: string };
        if (errBody?.message) {
          message = errBody.message;
        }
      } catch {
        // Use default message
      }
      reject(new Error(message));
    };

    xhr.onerror = () => {
      reject(new Error('Mất kết nối mạng khi tải tệp lên.'));
    };

    xhr.onabort = () => {
      reject(new Error('Đã hủy tải tệp lên.'));
    };

    xhr.send(formData);
  });
}

export async function deleteAttachment(attachmentId: number): Promise<void> {
  return apiFetch<void>(`/api/attachments/${attachmentId}`, {
    method: 'DELETE',
  });
}

export async function downloadAuthorizedFile(
  endpoint: string,
  fallbackFilename: string
): Promise<void> {
  const token = getStoredToken();
  const headers = new Headers();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(resolveApiUrl(endpoint), { headers });
  if (response.status === 401) {
    clearAuthSession();
    window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT));
    throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
  }
  if (!response.ok) {
    throw new Error('Không thể tải tệp xuống.');
  }

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = fallbackFilename || 'download';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }
}
