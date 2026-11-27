import { useAuthStore } from '../store/authStore';
import type { ConversationDto, ConversationMessageDto } from '../types';

// TODO(backend): replace with real endpoint
// Target endpoints:
//   GET    /api/v1/conversations
//   GET    /api/v1/conversations/:id/messages
//   DELETE /api/v1/conversations/:id

const CONVERSATIONS_KEY = (userId: string) => `docmind:${userId}:conversations`;
const MESSAGES_KEY = (userId: string, conversationId: string) =>
  `docmind:${userId}:messages:${conversationId}`;

function getCurrentUserId(): string | null {
  return useAuthStore.getState().user?.id ?? null;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export const conversationApi = {
  async list(): Promise<ConversationDto[]> {
    const userId = getCurrentUserId();
    if (!userId) return [];
    const items = readJson<ConversationDto[]>(CONVERSATIONS_KEY(userId), []);
    return items.sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
  },

  async getMessages(id: string): Promise<ConversationMessageDto[]> {
    const userId = getCurrentUserId();
    if (!userId) return [];
    return readJson<ConversationMessageDto[]>(MESSAGES_KEY(userId, id), []);
  },

  async remove(id: string): Promise<void> {
    const userId = getCurrentUserId();
    if (!userId) return;
    const existing = readJson<ConversationDto[]>(CONVERSATIONS_KEY(userId), []);
    const next = existing.filter((c) => c.id !== id);
    localStorage.setItem(CONVERSATIONS_KEY(userId), JSON.stringify(next));
    localStorage.removeItem(MESSAGES_KEY(userId, id));
  },

  // Local cache helpers used until backend conversation persistence endpoints exist
  async upsertConversation(conv: ConversationDto): Promise<void> {
    const userId = getCurrentUserId();
    if (!userId) return;
    const existing = readJson<ConversationDto[]>(CONVERSATIONS_KEY(userId), []);
    const idx = existing.findIndex((c) => c.id === conv.id);
    if (idx >= 0) {
      existing[idx] = conv;
    } else {
      existing.unshift(conv);
    }
    localStorage.setItem(CONVERSATIONS_KEY(userId), JSON.stringify(existing));
  },

  async saveMessages(id: string, messages: ConversationMessageDto[]): Promise<void> {
    const userId = getCurrentUserId();
    if (!userId) return;
    localStorage.setItem(MESSAGES_KEY(userId, id), JSON.stringify(messages));
  },
};
