import { create } from 'zustand';
import { conversationApi } from '../services/conversationApi';
import { useAuthStore } from './authStore';
import type {
  ChatMessage,
  ConversationDto,
  ConversationMessageDto,
} from '../types';

const ACTIVE_CHAT_KEY = (userId: string) => `docmind:${userId}:activeConversationId`;
const STREAM_PREF_KEY = (userId: string) => `docmind:${userId}:streamTokens`;

function getUserId(): string | null {
  return useAuthStore.getState().user?.id ?? null;
}

function toChatMessage(dto: ConversationMessageDto): ChatMessage {
  return {
    id: dto.id,
    role: dto.messageType === 'USER' ? 'user' : 'assistant',
    content: dto.content,
    citations: dto.citations,
    timestamp: new Date(dto.createdAt),
    responseTimeMs: dto.responseTimeMs,
  };
}

function toMessageDto(msg: ChatMessage): ConversationMessageDto {
  return {
    id: msg.id,
    messageType: msg.role === 'user' ? 'USER' : 'ASSISTANT',
    content: msg.content,
    createdAt:
      msg.timestamp instanceof Date
        ? msg.timestamp.toISOString()
        : new Date(msg.timestamp).toISOString(),
    citations: msg.citations,
    responseTimeMs: msg.responseTimeMs,
  };
}

function deriveTitle(messages: ChatMessage[], fallback = 'New Chat'): string {
  const firstUser = messages.find((m) => m.role === 'user' && m.content.trim());
  if (!firstUser) return fallback;
  const text = firstUser.content.trim().replace(/\s+/g, ' ');
  return text.length > 44 ? `${text.slice(0, 44)}...` : text;
}

interface ConversationState {
  conversations: ConversationDto[];
  activeConversationId: string;
  messagesByConversation: Record<string, ChatMessage[]>;
  streamTokens: boolean;
  loadingChats: boolean;

  loadChats: () => Promise<void>;
  newChat: () => string;
  selectChat: (id: string) => Promise<void>;
  deleteChat: (id: string) => Promise<void>;
  appendMessage: (conversationId: string, message: ChatMessage) => Promise<void>;
  updateMessage: (
    conversationId: string,
    messageId: string,
    updater: (prev: ChatMessage) => ChatMessage
  ) => Promise<void>;
  setActiveConversationId: (id: string) => void;
  setStreamTokens: (val: boolean) => void;
  reset: () => void;
}

export const useConversationStore = create<ConversationState>((set, get) => ({
  conversations: [],
  activeConversationId: crypto.randomUUID(),
  messagesByConversation: {},
  streamTokens: true,
  loadingChats: false,

  loadChats: async () => {
    const userId = getUserId();
    if (!userId) return;

    const savedStreamPref = localStorage.getItem(STREAM_PREF_KEY(userId));
    const streamTokens = savedStreamPref !== null ? savedStreamPref === 'true' : true;

    set({ loadingChats: true, streamTokens });
    try {
      const list = await conversationApi.list();
      const savedActiveId = localStorage.getItem(ACTIVE_CHAT_KEY(userId));
      const activeExists = savedActiveId && list.some((c) => c.id === savedActiveId);

      const activeId = activeExists
        ? savedActiveId
        : list[0]?.id ?? crypto.randomUUID();

      localStorage.setItem(ACTIVE_CHAT_KEY(userId), activeId);

      const messagesMap: Record<string, ChatMessage[]> = {};
      if (activeExists || list.length > 0) {
        const dtos = await conversationApi.getMessages(activeId);
        messagesMap[activeId] = dtos.map(toChatMessage);
      }

      set({
        conversations: list,
        activeConversationId: activeId,
        messagesByConversation: messagesMap,
      });
    } finally {
      set({ loadingChats: false });
    }
  },

  newChat: () => {
    const id = crypto.randomUUID();
    const userId = getUserId();
    if (userId) {
      localStorage.setItem(ACTIVE_CHAT_KEY(userId), id);
    }
    set((state) => ({
      activeConversationId: id,
      messagesByConversation: {
        ...state.messagesByConversation,
        [id]: state.messagesByConversation[id] ?? [],
      },
    }));
    return id;
  },

  selectChat: async (id: string) => {
    const userId = getUserId();
    if (userId) {
      localStorage.setItem(ACTIVE_CHAT_KEY(userId), id);
    }
    const cached = get().messagesByConversation[id];
    if (!cached) {
      const dtos = await conversationApi.getMessages(id);
      set((state) => ({
        activeConversationId: id,
        messagesByConversation: {
          ...state.messagesByConversation,
          [id]: dtos.map(toChatMessage),
        },
      }));
    } else {
      set({ activeConversationId: id });
    }
  },

  deleteChat: async (id: string) => {
    await conversationApi.remove(id);
    const remaining = get().conversations.filter((c) => c.id !== id);
    const { [id]: _, ...restMessages } = get().messagesByConversation;
    const wasActive = get().activeConversationId === id;

    let nextActiveId = get().activeConversationId;
    if (wasActive) {
      nextActiveId = remaining[0]?.id ?? crypto.randomUUID();
      const userId = getUserId();
      if (userId) {
        localStorage.setItem(ACTIVE_CHAT_KEY(userId), nextActiveId);
      }
      if (remaining[0] && !restMessages[nextActiveId]) {
        const dtos = await conversationApi.getMessages(nextActiveId);
        restMessages[nextActiveId] = dtos.map(toChatMessage);
      }
    }

    set({
      conversations: remaining,
      activeConversationId: nextActiveId,
      messagesByConversation: restMessages,
    });
  },

  appendMessage: async (conversationId: string, message: ChatMessage) => {
    const prevMessages = get().messagesByConversation[conversationId] ?? [];
    const nextMessages = [...prevMessages, message];
    const nowIso = new Date().toISOString();

    const existingConv = get().conversations.find((c) => c.id === conversationId);
    const updatedConv: ConversationDto = {
      id: conversationId,
      title: existingConv?.title && existingConv.title !== 'New Chat'
        ? existingConv.title
        : deriveTitle(nextMessages),
      createdAt: existingConv?.createdAt ?? nowIso,
      updatedAt: nowIso,
    };

    const nextConvs = [
      updatedConv,
      ...get().conversations.filter((c) => c.id !== conversationId),
    ];

    set((state) => ({
      conversations: nextConvs,
      messagesByConversation: {
        ...state.messagesByConversation,
        [conversationId]: nextMessages,
      },
    }));

    await conversationApi.upsertConversation(updatedConv);
    await conversationApi.saveMessages(conversationId, nextMessages.map(toMessageDto));
  },

  updateMessage: async (conversationId, messageId, updater) => {
    const prevMessages = get().messagesByConversation[conversationId] ?? [];
    const nextMessages = prevMessages.map((m) =>
      m.id === messageId ? updater(m) : m
    );
    const nowIso = new Date().toISOString();
    const existingConv = get().conversations.find((c) => c.id === conversationId);
    const updatedConv: ConversationDto = {
      id: conversationId,
      title: existingConv?.title ?? deriveTitle(nextMessages),
      createdAt: existingConv?.createdAt ?? nowIso,
      updatedAt: nowIso,
    };

    set((state) => ({
      conversations: [
        updatedConv,
        ...state.conversations.filter((c) => c.id !== conversationId),
      ],
      messagesByConversation: {
        ...state.messagesByConversation,
        [conversationId]: nextMessages,
      },
    }));

    await conversationApi.upsertConversation(updatedConv);
    await conversationApi.saveMessages(conversationId, nextMessages.map(toMessageDto));
  },

  setActiveConversationId: (id: string) => {
    const userId = getUserId();
    if (userId) {
      localStorage.setItem(ACTIVE_CHAT_KEY(userId), id);
    }
    set({ activeConversationId: id });
  },

  setStreamTokens: (val: boolean) => {
    const userId = getUserId();
    if (userId) {
      localStorage.setItem(STREAM_PREF_KEY(userId), String(val));
    }
    set({ streamTokens: val });
  },

  reset: () => {
    set({
      conversations: [],
      activeConversationId: crypto.randomUUID(),
      messagesByConversation: {},
      streamTokens: true,
      loadingChats: false,
    });
  },
}));
