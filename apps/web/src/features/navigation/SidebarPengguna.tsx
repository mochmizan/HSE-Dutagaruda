import React from 'react';
import { Loader2, LogOut, Moon, Sun } from 'lucide-react';

interface SidebarPenggunaProps {
  namaPengguna: string;
  isDarkMode: boolean;
  onToggleTheme: (e?: React.MouseEvent) => void;
  onKeluar: () => void;
  keluarBerjalan?: boolean;
}

/** Footer bilah samping: identitas pengguna, pengalih tema, dan tombol keluar. */
export const SidebarPengguna: React.FC<SidebarPenggunaProps> = ({
  namaPengguna,
  isDarkMode,
  onToggleTheme,
  onKeluar,
  keluarBerjalan = false,
}) => (
  <div className="p-2 border-t border-[var(--border)]">
    <div className="flex items-center justify-between px-1.5 py-1">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-7 h-7 rounded-[6px] bg-emerald-600/90 dark:bg-emerald-500/20 text-white dark:text-emerald-300 ring-1 ring-emerald-700/20 dark:ring-emerald-400/25 flex items-center justify-center text-[11px] font-semibold flex-shrink-0">
          {namaPengguna.slice(0, 2).toUpperCase()}
        </div>
        <div className="truncate">
          <div className="text-sm font-semibold text-[var(--primary)] leading-tight truncate">
            {namaPengguna}
          </div>
          <div className="text-[11px] text-[var(--muted)] truncate">Petugas Pemeriksa K3</div>
        </div>
      </div>

      <div className="flex items-center gap-1 flex-shrink-0">
        <button
          type="button"
          onClick={(e) => onToggleTheme(e)}
          aria-label={isDarkMode ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
          title={isDarkMode ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
          className="hit-expand w-7 h-7 rounded-[6px] flex items-center justify-center text-[var(--secondary)] hover:text-[var(--primary)] hover:bg-[var(--bg-hover)] cursor-pointer pressable transition-colors"
        >
          {isDarkMode ? <Sun size={14} strokeWidth={1.75} className="text-amber-400" /> : <Moon size={14} strokeWidth={1.75} />}
        </button>
        <button
          type="button"
          onClick={onKeluar}
          disabled={keluarBerjalan}
          aria-label="Keluar dari aplikasi"
          title="Keluar"
          className="hit-expand w-7 h-7 rounded-[6px] flex items-center justify-center text-[var(--secondary)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-[var(--bg-hover)] cursor-pointer pressable transition-colors disabled:opacity-40"
        >
          {keluarBerjalan ? <Loader2 size={14} className="animate-spin" /> : <LogOut size={14} strokeWidth={1.75} />}
        </button>
      </div>
    </div>
  </div>
);
