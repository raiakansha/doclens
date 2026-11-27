import api, { authFetch } from '../services/api';
import type {
  ApiResponse,
  ChatRequest,
  ChatResponse,
  DocumentResponse,
  SearchRequest,
  SearchResult,
} from '../types';

// ─── Documents ──────────────────────────────────────────────────────────────

export const uploadDocument = (
  file: File,
  onProgress?: (pct: number) => void
): Promise<ApiResponse<DocumentResponse>> => {
  const form = new FormData();
  form.append('file', file);
  return api
    .post<ApiResponse<DocumentResponse>>('/documents/upload', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (e) => {
        if (onProgress && e.total) onProgress(Math.round((e.loaded * 100) / e.total));
      },
    })
    .then((r) => r.data);
};

export const uploadMultipleDocuments = (
  files: File[],
  onProgress?: (pct: number) => void
): Promise<ApiResponse<DocumentResponse[]>> => {
  const form = new FormData();
  files.forEach((f) => form.append('files', f));
  return api
    .post<ApiResponse<DocumentResponse[]>>('/documents/upload-mutiple', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (e) => {
        if (onProgress && e.total) onProgress(Math.round((e.loaded * 100) / e.total));
      },
    })
    .then((r) => r.data);
};

/** Current user's own documents (GET /api/v1/documents/user). */
export const getMyDocuments = (): Promise<ApiResponse<DocumentResponse[]>> =>
  api.get<ApiResponse<DocumentResponse[]>>('/documents/user').then((r) => r.data);

/** Admin-only endpoint (GET /api/v1/documents). Requires ADMIN role. */
export const getAllDocuments = (): Promise<ApiResponse<DocumentResponse[]>> =>
  api.get<ApiResponse<DocumentResponse[]>>('/documents').then((r) => r.data);

export const getDocumentById = (id: string): Promise<ApiResponse<DocumentResponse>> =>
  api.get<ApiResponse<DocumentResponse>>(`/documents/${id}`).then((r) => r.data);

export const deleteDocument = (id: string): Promise<ApiResponse<void>> =>
  api.delete<ApiResponse<void>>(`/documents/${id}`).then((r) => r.data);

export const documentApi = {
  getMine: getMyDocuments,
  getAll: getAllDocuments,
  getById: getDocumentById,
  upload: uploadDocument,
  uploadMultiple: uploadMultipleDocuments,
  remove: deleteDocument,
};

// ─── Chat ────────────────────────────────────────────────────────────────────

export const queryChat = (req: ChatRequest): Promise<ApiResponse<ChatResponse>> =>
  api.post<ApiResponse<ChatResponse>>('/chat/query', req).then((r) => r.data);

export const searchSimilarity = (req: SearchRequest): Promise<ApiResponse<SearchResult>> =>
  api.post<ApiResponse<SearchResult>>('/chat/search/similarity', req).then((r) => r.data);

export const streamChat = async (
  req: ChatRequest,
  onChunk: (token: string) => void,
  signal?: AbortSignal
): Promise<void> => {
  const response = await authFetch('/api/v1/chat/stream', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream, text/plain',
    },
    body: JSON.stringify(req),
    signal,
  });

  if (!response.ok) {
    let errorMsg = `Server error: ${response.status}`;
    try {
      const errJson = await response.json();
      if (errJson?.message) errorMsg = errJson.message;
    } catch {
      // ignore
    }
    throw new Error(errorMsg);
  }

  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const data = await response.json();
    if (Array.isArray(data)) {
      for (const item of data) {
        if (typeof item === 'string' && item !== '[DONE]') {
          onChunk(item);
        }
      }
    } else if (data && typeof data === 'object') {
      const text =
        (data as Record<string, unknown>).answer ??
        ((data as Record<string, unknown>).data as Record<string, unknown>)?.answer ??
        (data as Record<string, unknown>).message ??
        '';
      if (typeof text === 'string' && text) {
        onChunk(text);
      }
    }
    return;
  }

  if (!response.body) {
    throw new Error('ReadableStream not supported by browser.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  const isSse = contentType.includes('text/event-stream');

  if (!isSse) {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = decoder.decode(value, { stream: true });
      if (chunk) {
        onChunk(chunk);
      }
    }
    const tail = decoder.decode();
    if (tail) {
      onChunk(tail);
    }
    return;
  }

  let buffer = '';
  const emitSseEvent = (rawEvent: string): boolean => {
    const dataLines: string[] = [];
    for (const line of rawEvent.split(/\r?\n/)) {
      if (line.startsWith('data:')) {
        dataLines.push(line.slice(5));
      }
    }
    if (dataLines.length === 0) return false;

    let payload = dataLines.join('\n');
    if (payload.trim() === '[DONE]') {
      return true;
    }
    if (
      (payload.startsWith('"') && payload.endsWith('"')) ||
      (payload.startsWith("'") && payload.endsWith("'"))
    ) {
      try {
        payload = JSON.parse(payload);
      } catch {
        payload = payload.slice(1, -1);
      }
    }
    if (payload) {
      onChunk(payload);
    }
    return false;
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split(/\r?\n\r?\n/);
    buffer = events.pop() || '';

    for (const rawEvent of events) {
      if (emitSseEvent(rawEvent)) {
        return;
      }
    }
  }

  if (buffer.trim()) {
    emitSseEvent(buffer);
  }
};
