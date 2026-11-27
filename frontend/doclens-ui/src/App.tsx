import React, { useState, useEffect, useRef } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import toast from 'react-hot-toast';
import Header from './components/Header';
import LeftSidebar from './components/LeftSidebar';
import MainChatView from './components/MainChatView';
import SearchModal from './components/SearchModal';
import DocumentDetailModal from './components/DocumentDetailModal';
import ProtectedRoute from './components/ProtectedRoute';
import Login from './pages/Login';
import Register from './pages/Register';
import type { DocumentResponse, ChatMessage } from './types';
import { queryChat, streamChat } from './api/client';
import { useAuthStore } from './store/authStore';
import { useDocumentStore } from './store/documentStore';
import { useConversationStore } from './store/conversationStore';

const Workspace: React.FC = () => {
  const userId = useAuthStore((s) => s.user?.id);

  const documents = useDocumentStore((s) => s.documents);
  const selectedDocId = useDocumentStore((s) => s.selectedDocId);
  const uploading = useDocumentStore((s) => s.uploading);
  const uploadProgress = useDocumentStore((s) => s.uploadProgress);
  const fetchDocuments = useDocumentStore((s) => s.fetchDocuments);
  const uploadFiles = useDocumentStore((s) => s.uploadFiles);
  const removeDocument = useDocumentStore((s) => s.removeDocument);
  const setSelectedDocId = useDocumentStore((s) => s.setSelectedDocId);

  const activeConversationId = useConversationStore((s) => s.activeConversationId);
  const messagesByConversation = useConversationStore((s) => s.messagesByConversation);
  const streamTokens = useConversationStore((s) => s.streamTokens);
  const loadChats = useConversationStore((s) => s.loadChats);
  const newChat = useConversationStore((s) => s.newChat);
  const appendMessage = useConversationStore((s) => s.appendMessage);
  const updateMessage = useConversationStore((s) => s.updateMessage);
  const setStreamTokens = useConversationStore((s) => s.setStreamTokens);

  const messages = messagesByConversation[activeConversationId] ?? [];

  const [loadingChat, setLoadingChat] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Theme state (dark / light)
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    return (localStorage.getItem('doclens-theme') as 'dark' | 'light') || 'dark';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'light') {
      root.classList.add('light');
      root.classList.remove('dark');
    } else {
      root.classList.add('dark');
      root.classList.remove('light');
    }
    localStorage.setItem('doclens-theme', theme);
  }, [theme]);

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  // Modals
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [selectedDetailDoc, setSelectedDetailDoc] = useState<DocumentResponse | null>(null);
  const [detailModalOpen, setDetailModalOpen] = useState(false);

  useEffect(() => {
    if (!userId) return;
    fetchDocuments().catch(() => {
      // 401 is handled by interceptor
    });
    loadChats().catch(() => {
      // ignore local cache read errors
    });
  }, [userId, fetchDocuments, loadChats]);

  const handleUploadFiles = async (files: File[]) => {
    if (files.length === 0) return;
    try {
      const ok = await uploadFiles(files);
      if (ok) {
        toast.success(`Successfully uploaded ${files.length} file(s)!`);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Upload failed';
      toast.error(msg);
    }
  };

  const handleTriggerUpload = () => {
    fileInputRef.current?.click();
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      handleUploadFiles(Array.from(e.target.files));
      e.target.value = '';
    }
  };

  const handleSendMessage = async (text: string) => {
    if (!text.trim() || loadingChat) return;

    const convId = activeConversationId || newChat();
    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: text.trim(),
      timestamp: new Date(),
    };

    await appendMessage(convId, userMsg);
    setLoadingChat(true);

    const startTime = Date.now();

    if (streamTokens) {
      const aiMsgId = crypto.randomUUID();
      const aiMsg: ChatMessage = {
        id: aiMsgId,
        role: 'assistant',
        content: '',
        timestamp: new Date(),
      };
      await appendMessage(convId, aiMsg);

      try {
        await streamChat(
          {
            question: text.trim(),
            documentId: selectedDocId || undefined,
            topK: 5,
            conversationId: convId,
          },
          (token) => {
            void updateMessage(convId, aiMsgId, (m) => ({
              ...m,
              content: m.content + token,
            }));
          }
        );
        const elapsed = Date.now() - startTime;
        await updateMessage(convId, aiMsgId, (m) => ({
          ...m,
          responseTimeMs: elapsed,
        }));
      } catch (err: unknown) {
        const errorMsg =
          err instanceof Error ? err.message : 'Streaming request failed';
        toast.error(`Streaming failed: ${errorMsg}`);
      } finally {
        setLoadingChat(false);
      }
    } else {
      try {
        const resp = await queryChat({
          question: text.trim(),
          documentId: selectedDocId || undefined,
          topK: 5,
          conversationId: convId,
        });

        if (resp.success) {
          const aiMsg: ChatMessage = {
            id: crypto.randomUUID(),
            role: 'assistant',
            content: resp.data.answer,
            citations: resp.data.citations,
            timestamp: new Date(),
            responseTimeMs: resp.data.responseTimeMs,
          };
          await appendMessage(convId, aiMsg);
        }
      } catch {
        toast.error('Failed to get answer. Please check your backend connection.');
      } finally {
        setLoadingChat(false);
      }
    }
  };

  const handleClearChat = () => {
    newChat();
    toast.success('Started a new chat');
  };

  const handleOpenDocDetail = (doc: DocumentResponse) => {
    setSelectedDetailDoc(doc);
    setDetailModalOpen(true);
  };

  const handleDocumentDeleted = (deletedId: string) => {
    removeDocument(deletedId);
  };

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-[#070a11] text-slate-100 antialiased font-sans">
      <Header
        documents={documents}
        selectedDocId={selectedDocId}
        onSelectDoc={setSelectedDocId}
        onOpenSearchModal={() => setSearchModalOpen(true)}
        theme={theme}
        onToggleTheme={handleToggleTheme}
      />

      <div className="flex-1 flex overflow-hidden">
        <LeftSidebar
          documents={documents}
          selectedDocId={selectedDocId}
          onSelectDocId={setSelectedDocId}
          onOpenDocDetail={handleOpenDocDetail}
          onUploadFiles={handleUploadFiles}
          uploading={uploading}
          uploadProgress={uploadProgress}
        />

        <MainChatView
          messages={messages}
          loading={loadingChat}
          onSendMessage={handleSendMessage}
          onClearChat={handleClearChat}
          selectedDocId={selectedDocId}
          documents={documents}
          streamTokens={streamTokens}
          onToggleStreamTokens={setStreamTokens}
          onTriggerUpload={handleTriggerUpload}
        />
      </div>

      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileInputChange}
        multiple
        accept=".pdf,.doc,.docx,.txt,.md,.csv"
        className="hidden"
      />

      <SearchModal
        open={searchModalOpen}
        onClose={() => setSearchModalOpen(false)}
        selectedDocId={selectedDocId}
      />

      <DocumentDetailModal
        open={detailModalOpen}
        document={selectedDetailDoc}
        onClose={() => setDetailModalOpen(false)}
        onSelectDocForChat={(id) => {
          setSelectedDocId(id);
          toast.success('Document selected for chat context');
        }}
        onDocumentDeleted={handleDocumentDeleted}
      />
    </div>
  );
};

const App: React.FC = () => {
  return (
    <BrowserRouter>
      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            background: '#111726',
            color: '#f1f5f9',
            border: '1px solid #242e47',
            borderRadius: '12px',
            fontSize: '13px',
          },
        }}
      />
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route element={<ProtectedRoute />}>
          <Route path="/" element={<Workspace />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
};

export default App;
