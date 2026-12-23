import React from 'react';
import { Search } from 'lucide-react';
import { ViewToggle, type ViewMode } from '@/components/ui';

export type FilterTab = 'ALL' | 'COMPLETED';

interface FilterBarProps {
  filterTab: FilterTab;
  onFilterTab: (tab: FilterTab) => void;
  total: number;
  completed: number;
  zona: string[];
  zoneFilter: string;
  onZoneFilter: (zona: string) => void;
  searchQuery: string;
  onSearchQuery: (q: string) => void;
  viewMode: ViewMode;
  onViewMode: (mode: ViewMode) => void;
}

const KELAS_TAB = (aktif: boolean) =>
  `h-7 px-3 rounded-[5px] font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
    aktif
      ? 'tactile-pill-active text-[var(--primary)]'
      : 'text-[var(--secondary)] hover:text-[var(--primary)]'
  }`;

/**
 * Tab filter status (Total Unit & Selesai Diperiksa), saringan zona, kotak cari,
 * dan pengalih tabel/kartu. Sesuai revisi: tab "Sedang Berjalan (On Progress)"
 * dihapus, menyisakan Total Unit dan Selesai Diperiksa.
 */
export const FilterBar: React.FC<FilterBarProps> = ({
  filterTab,
  onFilterTab,
  total,
  completed,
  zona,
  zoneFilter,
  onZoneFilter,
  searchQuery,
  onSearchQuery,
  viewMode,
  onViewMode,
}) => (
  <div className="no-print flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-2.5 pb-3.5 mb-4 border-b border-[var(--border)]">
    <div className="flex items-center gap-0.5 tactile-well p-0.5 rounded-[7px] text-xs flex-wrap">
      <button type="button" onClick={() => onFilterTab('ALL')} className={KELAS_TAB(filterTab === 'ALL')}>
        <span>Total Unit</span>
        <span className="text-[11px] font-mono font-semibold px-1.5 py-0.5 leading-none rounded-full tabular-nums bg-[var(--bg-hover)] text-[var(--secondary)]">
          {total}
        </span>
      </button>

      <button
        type="button"
        onClick={() => onFilterTab('COMPLETED')}
        className={KELAS_TAB(filterTab === 'COMPLETED')}
      >
        <span>Selesai Diperiksa</span>
        <span className="text-[11px] font-mono font-semibold px-1.5 py-0.5 leading-none rounded-full tabular-nums bg-emerald-500/14 text-emerald-700 dark:text-emerald-400">
          {completed}
        </span>
      </button>
    </div>

    <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
      <select
        value={zoneFilter}
        onChange={(e) => onZoneFilter(e.target.value)}
        aria-label="Filter zona"
        className="h-8 text-xs font-medium px-2.5 rounded-[6px] tactile-well text-[var(--primary)] focus:outline-none focus:border-[#2f80ed] cursor-pointer"
      >
        <option value="ALL" className="bg-[var(--bg-elevated)] text-[var(--primary)]">Semua Zona ({zona.length})</option>
        {zona.map((z) => (
          <option key={z} value={z} className="bg-[var(--bg-elevated)] text-[var(--primary)]">
            {z}
          </option>
        ))}
      </select>

      <div className="relative min-w-[180px] flex-1 sm:flex-initial">
        <Search size={13} strokeWidth={1.75} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--muted)] pointer-events-none" />
        <input
          type="search"
          spellCheck={false}
          autoComplete="off"
          aria-label="Cari unit atau zona"
          placeholder="Cari unit atau zona…"
          value={searchQuery}
          onChange={(e) => onSearchQuery(e.target.value)}
          className="w-full h-8 pl-8 pr-2.5 text-xs tactile-well rounded-[6px] text-[var(--primary)] placeholder-[var(--muted)] focus:outline-none focus:border-[#2f80ed] transition-colors"
        />
      </div>

      <ViewToggle value={viewMode} onChange={onViewMode} />
    </div>
  </div>
);
