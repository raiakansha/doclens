import React, { useState } from 'react';
import { MessageSquare, Plus, Trash2, Check, X } from 'lucide-react';
import { useConversationStore } from '../store/conversationStore';

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const sec = Math.max(0, Math.floor(diffMs / 1000));
  if (sec < 60) return 'Just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const days = Math.floor(hr / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

const ChatsPanel: React.FC = () => {
  const conversations = useConversationStore((s) => s.conversations);
  const activeConversationId = useConversationStore((s) => s.activeConversationId);
  const newChat = useConversationStore((s) => s.newChat);
  const selectChat = useConversationStore((s) => s.selectChat);
  const deleteChat = useConversationStore((s) => s.deleteChat);

  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="p-3 border-b border-[#1b2437]">
        <button
          onClick={() => {
            setConfirmingId(null);
            newChat();
          }}
          className="w-full flex items-center justify-center gap-2 py-2 px-3 bg-[#0078ff] hover:bg-blue-600 text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer shadow-md shadow-blue-500/20"
        >
          <Plus className="w-4 h-4" />
          <span>New chat</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        <div className="flex items-center justify-between px-1 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
          <span>Conversations ({conversations.length})</span>
        </div>

        {conversations.length === 0 ? (
          <div className="text-center py-10 px-3 text-xs text-slate-500">
            No saved chats yet. Send a message to start a conversation.
          </div>
        ) : (
          conversations.map((conv) => {
            const isActive = conv.id === activeConversationId;
            const isConfirming = confirmingId === conv.id;

            return (
              <div
                key={conv.id}
                onClick={() => {
                  if (!isConfirming) {
                    selectChat(conv.id);
                  }
                }}
                className={`group p-3 rounded-xl border cursor-pointer transition-all ${
                  isActive
                    ? 'bg-blue-600/15 border-blue-500/40 text-white'
                    : 'bg-[#121827]/60 border-[#1b2437] hover:border-slate-700 hover:bg-[#161e31] text-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <MessageSquare
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isActive ? 'text-blue-400' : 'text-slate-400'
                      }`}
                    />
                    <span className="text-xs font-semibold truncate">
                      {conv.title || 'New Chat'}
                    </span>
                  </div>

                  {isConfirming ? (
                    <div
                      className="flex items-center gap-1 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        onClick={async () => {
                          await deleteChat(conv.id);
                          setConfirmingId(null);
                        }}
                        className="p-1 rounded bg-rose-500/20 text-rose-400 hover:bg-rose-500/30 transition-colors"
                        title="Confirm delete"
                      >
                        <Check className="w-3 h-3" />
                      </button>
                      <button
                        onClick={() => setConfirmingId(null)}
                        className="p-1 rounded bg-[#1b2437] text-slate-400 hover:text-slate-200 transition-colors"
                        title="Cancel"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmingId(conv.id);
                      }}
                      className="opacity-0 group-hover:opacity-100 p-1 rounded text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-all shrink-0"
                      title="Delete chat"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="mt-1.5 pl-5 text-[10px] text-slate-400">
                  {formatRelativeTime(conv.updatedAt)}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default ChatsPanel;
