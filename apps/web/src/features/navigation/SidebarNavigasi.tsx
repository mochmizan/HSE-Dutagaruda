import React from 'react';
import { CalendarDays } from 'lucide-react';
import type { ViewHalaman } from './sidebarTypes';

interface SidebarNavigasiProps {
  currentView: ViewHalaman;
  onNavigateView?: (view: ViewHalaman) => void;
}

/** Menu utama bilah samping: satu baris kalender inspeksi. */
export const SidebarNavigasi: React.FC<SidebarNavigasiProps> = ({ currentView, onNavigateView }) => (
  <div className="px-2 pt-3">
    <div className="px-2 h-6 flex items-center text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
      Navigasi
    </div>

    <div className="flex flex-col">
      <button
        type="button"
        onClick={() => onNavigateView?.('dashboard')}
        className={`w-full h-8 flex items-center gap-2 px-2 text-sm rounded-[6px] cursor-pointer transition-colors pressable-subtle ${
          currentView === 'dashboard'
            ? 'tactile-pill-active font-semibold text-[var(--primary)]'
            : 'font-medium text-[var(--secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--primary)]'
        }`}
      >
        <span className="w-4 h-4 flex items-center justify-center flex-shrink-0">
          <CalendarDays size={15} strokeWidth={1.75} className={currentView === 'dashboard' ? 'text-[#2383e2]' : ''} />
        </span>
        <span className="flex-1 text-left truncate">Kalender Inspeksi</span>
      </button>
    </div>
  </div>
);
