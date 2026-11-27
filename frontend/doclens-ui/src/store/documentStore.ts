import { create } from 'zustand';
import { documentApi } from '../api/client';
import type { DocumentResponse } from '../types';

interface DocumentState {
  documents: DocumentResponse[];
  selectedDocId: string;
  loading: boolean;
  uploading: boolean;
  uploadProgress: number;
  fetchDocuments: () => Promise<void>;
  refresh: () => Promise<void>;
  uploadFiles: (files: File[]) => Promise<boolean>;
  addDocuments: (docs: DocumentResponse[]) => void;
  removeDocument: (id: string) => void;
  setSelectedDocId: (id: string) => void;
  reset: () => void;
}

export const useDocumentStore = create<DocumentState>((set, get) => ({
  documents: [],
  selectedDocId: '',
  loading: false,
  uploading: false,
  uploadProgress: 0,

  fetchDocuments: async () => {
    set({ loading: true });
    try {
      const resp = await documentApi.getMine();
      if (resp.success) {
        const docs = resp.data ?? [];
        const currentSelected = get().selectedDocId;
        const stillExists = docs.some((d) => d.id === currentSelected);
        set({
          documents: docs,
          selectedDocId: stillExists ? currentSelected : '',
        });
      }
    } finally {
      set({ loading: false });
    }
  },

  refresh: async () => {
    await get().fetchDocuments();
  },

  uploadFiles: async (files: File[]) => {
    if (files.length === 0) return false;
    set({ uploading: true, uploadProgress: 10 });
    try {
      const resp = await documentApi.uploadMultiple(files, (pct) => {
        set({ uploadProgress: pct });
      });
      if (resp.success) {
        await get().fetchDocuments();
        return true;
      }
      return false;
    } finally {
      set({ uploading: false, uploadProgress: 0 });
    }
  },

  addDocuments: (docs: DocumentResponse[]) => {
    set((state) => {
      const map = new Map(state.documents.map((d) => [d.id, d]));
      docs.forEach((d) => map.set(d.id, d));
      return { documents: Array.from(map.values()) };
    });
  },

  removeDocument: (id: string) => {
    set((state) => ({
      documents: state.documents.filter((d) => d.id !== id),
      selectedDocId: state.selectedDocId === id ? '' : state.selectedDocId,
    }));
  },

  setSelectedDocId: (id: string) => {
    set({ selectedDocId: id });
  },

  reset: () => {
    set({
      documents: [],
      selectedDocId: '',
      loading: false,
      uploading: false,
      uploadProgress: 0,
    });
  },
}));
