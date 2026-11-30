import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Search,
  ExternalLink,
  Sun,
  Moon,
  Layers,
  LogOut,
  Palette,
  Check,
} from 'lucide-react';
import type { DocumentResponse } from '../types';
import { useAuthStore } from '../store/authStore';
import { ACCENT_OPTIONS, useThemeStore } from '../store/themeStore';

interface HeaderProps {
  documents: DocumentResponse[];
  selectedDocId: string;
  onSelectDoc: (id: string) => void;
  onOpenSearchModal: () => void;
}

function getInitials(username?: string): string {
  if (!username) return 'U';
  return username.slice(0, 2).toUpperCase();
}

const Header: React.FC<HeaderProps> = ({
  documents,
  selectedDocId,
  onSelectDoc,
  onOpenSearchModal,
}) => {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);

  const mode = useThemeStore((s) => s.mode);
  const accent = useThemeStore((s) => s.accent);
  const toggleMode = useThemeStore((s) => s.toggleMode);
  const setAccent = useThemeStore((s) => s.setAccent);

  const [paletteOpen, setPaletteOpen] = useState(false);
  const paletteRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (paletteRef.current && !paletteRef.current.contains(e.target as Node)) {
        setPaletteOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const activeAccentOption =
    ACCENT_OPTIONS.find((opt) => opt.id === accent) ?? ACCENT_OPTIONS[0];

  return (
    <header className="h-14 bg-[#0b0f19] border-b border-[#1b2437] px-4 flex items-center justify-between shrink-0 select-none relative z-30">
      {/* Left Logo & Brand */}
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-xl btn-aesthetic-primary flex items-center justify-center">
          <Layers className="w-4 h-4 text-white" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-sm font-bold text-white tracking-tight">DocLens</h1>
            <span
              className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full flex items-center gap-1 border"
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderColor: 'var(--accent-border)',
                color: 'var(--accent-text)',
              }}
            >
              <span
                className="w-1 h-1 rounded-full animate-pulse"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              />
              AI RAG
            </span>
          </div>
          <p className="text-[11px] text-slate-400">
            Spring AI • PostgreSQL pgvector • Local &amp; Cloud RAG
          </p>
        </div>
      </div>

      {/* Center Scope Selector Pill */}
      <div className="hidden md:flex items-center gap-2 bg-[#121827] border border-[#1b2437] rounded-full px-3 py-1">
        <span
          className="w-2 h-2 rounded-full animate-pulse"
          style={{ backgroundColor: 'var(--accent-primary)' }}
        />
        <span className="text-xs text-slate-400 font-medium">Scope:</span>
        <select
          value={selectedDocId}
          onChange={(e) => onSelectDoc(e.target.value)}
          className="bg-transparent text-xs text-slate-200 font-semibold focus:outline-none cursor-pointer pr-1"
        >
          <option value="" className="bg-[#0b0f19] text-white">
            All Documents ({documents.length})
          </option>
          {documents.map((d, idx) => (
            <option
              key={d?.id || `doc-${idx}`}
              value={d?.id || ''}
              className="bg-[#0b0f19] text-white"
            >
              {d?.fileName || 'Untitled Document'}
            </option>
          ))}
        </select>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-2.5">
        {/* Search Chunks Button (⌘K) */}
        <button
          onClick={onOpenSearchModal}
          className="btn-aesthetic-ghost flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-300 cursor-pointer"
        >
          <Search className="w-3.5 h-3.5 accent-text" />
          <span>Search Chunks</span>
          <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono text-slate-400 bg-[#1b2437] rounded">
            ⌘ K
          </kbd>
        </button>

        {/* Swagger Link */}
        <a
          href="/swagger-ui/index.html"
          target="_blank"
          rel="noreferrer"
          className="hidden sm:flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200 transition-colors px-2 py-1"
        >
          <span>Swagger API</span>
          <ExternalLink className="w-3 h-3" />
        </a>

        {/* Color Accent Picker Button */}
        <div className="relative" ref={paletteRef}>
          <button
            onClick={() => setPaletteOpen((o) => !o)}
            className="btn-aesthetic-ghost flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-300 cursor-pointer"
            title="Customize accent color"
          >
            <Palette className="w-3.5 h-3.5 accent-text" />
            <span
              className="w-2.5 h-2.5 rounded-full ring-2 ring-white/20"
              style={{
                background: `linear-gradient(135deg, ${activeAccentOption.swatch}, ${activeAccentOption.secondary})`,
              }}
            />
          </button>

          <AnimatePresence>
            {paletteOpen && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.96 }}
                transition={{ duration: 0.15 }}
                className="absolute right-0 mt-2 w-52 bg-[#0e1422] border border-[#242e47] rounded-2xl p-2.5 shadow-2xl z-50"
              >
                <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Accent Theme
                </div>
                <div className="mt-1 space-y-1">
                  {ACCENT_OPTIONS.map((opt) => {
                    const isSelected = opt.id === accent;
                    return (
                      <button
                        key={opt.id}
                        onClick={() => {
                          setAccent(opt.id);
                          setPaletteOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                          isSelected
                            ? 'accent-card-active text-white border'
                            : 'text-slate-300 hover:bg-[#161e31] border border-transparent'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className="w-4 h-4 rounded-full shadow-sm ring-1 ring-white/20"
                            style={{
                              background: `linear-gradient(135deg, ${opt.swatch}, ${opt.secondary})`,
                            }}
                          />
                          <span>{opt.label}</span>
                        </div>
                        {isSelected && <Check className="w-3.5 h-3.5 accent-text" />}
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Theme Toggle */}
        <button
          onClick={toggleMode}
          className="btn-aesthetic-ghost p-1.5 text-slate-400 hover:text-slate-200 rounded-lg cursor-pointer"
          title={mode === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
        >
          {mode === 'dark' ? (
            <Sun className="w-4 h-4 text-amber-400" />
          ) : (
            <Moon className="w-4 h-4 accent-text" />
          )}
        </button>

        {/* User Menu */}
        {user && (
          <div className="flex items-center gap-2.5 pl-3 border-l border-[#1b2437]">
            <div
              className="w-7 h-7 rounded-full border flex items-center justify-center text-[11px] font-bold accent-text"
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderColor: 'var(--accent-border)',
              }}
            >
              {getInitials(user.username)}
            </div>
            <div className="hidden sm:flex items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-200 max-w-[110px] truncate">
                {user.username}
              </span>
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                {user.role}
              </span>
            </div>
            <button
              onClick={handleLogout}
              className="flex items-center gap-1 px-2 py-1 text-xs text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors cursor-pointer"
              title="Logout"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Logout</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
};

export default Header;
