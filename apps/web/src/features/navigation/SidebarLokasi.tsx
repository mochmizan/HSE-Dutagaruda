import React from 'react';
import {
  BriefcaseMedical,
  Building2,
  ChevronDown,
  Flame,
  Footprints,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { LokasiRingkas } from '../konteksLokasi';
import type { KeadaanLokasi } from './aksiSidebar';
import type { HitungLokasi, MenuAksi, ViewHalaman } from './sidebarTypes';

interface SidebarLokasiProps {
  daftar: LokasiRingkas[];
  siteId: string;
  onPilih: (siteId: string) => void;
  keadaan: KeadaanLokasi;
  currentView: ViewHalaman;
  onNavigateView?: (view: ViewHalaman) => void;
  hitungLokasi: (siteId: string) => HitungLokasi;
  onBukaMenu: (menu: MenuAksi) => void;
  onSimpanSunting: (id: string) => void;
  onSimpanBaru: () => void;
}

function normalisasiNamaLokasi(nama: string): string {
  if (!nama || nama.trim().toLowerCase() === 'pabrik utama' || nama.trim().toLowerCase() === 'gedung utama') {
    return 'Kantor Pusat';
  }
  return nama;
}

/**
 * Seksi KANTOR PUSAT / LOKASI: menampilkan Kantor Pusat yang saat diklik
 * membuka 4 menu inspeksi: Inspeksi APAR, Inspeksi Hydrant, Kotak P3K, dan Safety Patrol.
 */
export const SidebarLokasi: React.FC<SidebarLokasiProps> = ({
  daftar,
  siteId,
  onPilih,
  keadaan,
  currentView,
  onNavigateView,
  hitungLokasi,
  onBukaMenu,
  onSimpanSunting,
  onSimpanBaru,
}) => (
  <div className="px-2 pt-4">
    <div className="px-2 h-6 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)] flex items-center justify-between">
      <span>Kantor Pusat &amp; Lokasi</span>
      <button
        type="button"
        onClick={() => {
          keadaan.setTambah(true);
          keadaan.setNamaBaru('');
        }}
        title="Tambah bagian / lokasi"
        aria-label="Tambah bagian / lokasi"
        className="w-6 h-6 rounded-[6px] flex items-center justify-center text-[var(--muted)] hover:text-[var(--primary)] hover:bg-[var(--bg-hover)] cursor-pointer pressable transition-colors"
      >
        <Plus size={13} strokeWidth={1.75} />
      </button>
    </div>

    <div className="flex flex-col">
    {daftar.map((site) => {
      const aktif = site.id === siteId;
      const terbuka = site.id === keadaan.terbukaId;
      const sedangSunting = site.id === keadaan.suntingId;
      const labelLokasi = normalisasiNamaLokasi(site.name);

      return (
        <div key={site.id}>
          <div
            onContextMenu={(e) => {
              e.preventDefault();
              onBukaMenu({ x: e.clientX, y: e.clientY, jenis: 'lokasi', id: site.id, nama: labelLokasi });
            }}
            className={`w-full h-8 flex items-center gap-2 px-2 text-sm rounded-[6px] cursor-pointer transition-colors pressable-subtle group ${
              aktif
                ? 'bg-[var(--bg-hover)] font-semibold text-[var(--primary)]'
                : 'font-medium text-[var(--secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--primary)]'
            }`}
          >
            {sedangSunting ? (
              <input
                autoFocus
                value={keadaan.namaSunting}
                onChange={(e) => keadaan.setNamaSunting(e.target.value)}
                onBlur={() => onSimpanSunting(site.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') onSimpanSunting(site.id);
                  if (e.key === 'Escape') keadaan.setSuntingId(null);
                }}
                aria-label="Nama lokasi"
                className="flex-1 min-w-0 text-sm bg-[var(--bg-main)] border border-[var(--border-strong)] rounded-[5px] px-2 py-0.5 text-[var(--primary)] focus:outline-none"
              />
            ) : (
              <button
                type="button"
                onClick={() => {
                  onPilih(site.id);
                  keadaan.setTerbukaId(terbuka ? null : site.id);
                }}
                title="Klik untuk membuka menu Inspeksi APAR, Hydrant, Kotak P3K, dan Safety Patrol"
                className="flex-1 min-w-0 flex items-center gap-2 cursor-pointer"
              >
                <span className="w-4 h-4 flex items-center justify-center flex-shrink-0">
                  <Building2 size={14} strokeWidth={1.75} className={aktif ? 'text-[#2383e2]' : 'text-[var(--muted)]'} />
                </span>
                <span className="flex-1 text-left truncate">{labelLokasi}</span>
                <ChevronDown
                  size={13}
                  strokeWidth={1.75}
                  className={`text-[var(--muted)] flex-shrink-0 transition-transform duration-200 ease-[var(--ease-out)] ${terbuka ? '' : '-rotate-90'}`}
                />
              </button>
            )}
          </div>

          {terbuka && !sedangSunting && (
            <div className="ml-4 mt-0.5 mb-1 flex flex-col border-l border-[var(--border)] pl-2">
              {(
                [
                  {
                    view: 'apar',
                    label: 'Inspeksi APAR',
                    ikon: <ShieldCheck size={14} strokeWidth={1.75} className="text-[#f2994a]" />,
                    badge: hitungLokasi(site.id).apar,
                    badgeKelas: 'bg-[#f2994a]/14 text-[#d67b26] dark:text-[#f2994a]',
                  },
                  {
                    view: 'hydrant',
                    label: 'Inspeksi Hydrant',
                    ikon: <Flame size={14} strokeWidth={1.75} className="text-[#eb5757]" />,
                    badge: hitungLokasi(site.id).hydrant,
                    badgeKelas: 'bg-[#eb5757]/14 text-[#d43f3f] dark:text-[#ff7369]',
                  },
                  {
                    view: 'p3k',
                    label: 'Kotak P3K',
                    ikon: <BriefcaseMedical size={14} strokeWidth={1.75} className="text-[#27ae60]" />,
                    badge: hitungLokasi(site.id).p3k,
                    badgeKelas: 'bg-[#27ae60]/14 text-[#1e8e4c] dark:text-[#4dab9a]',
                  },
                  {
                    view: 'patrol',
                    label: 'Safety Patrol Keamanan',
                    ikon: <Footprints size={14} strokeWidth={1.75} className="text-[#2f80ed]" />,
                    badge: 0,
                    badgeKelas: '',
                  },
                  {
                    view: 'patrol-kebersihan',
                    label: 'Safety Patrol Kebersihan',
                    ikon: <Sparkles size={14} strokeWidth={1.75} className="text-[#2f80ed]" />,
                    badge: 0,
                    badgeKelas: '',
                  },
                ] as const
              ).map((kat) => {
                const isItemActive = aktif && currentView === kat.view;
                return (
                  <button
                    key={kat.view}
                    type="button"
                    onClick={() => {
                      onPilih(site.id);
                      onNavigateView?.(kat.view);
                    }}
                    className={`w-full h-7 flex items-center gap-2 px-2 text-xs rounded-[6px] cursor-pointer transition-colors pressable-subtle ${
                      isItemActive
                        ? 'tactile-pill-active font-semibold text-[var(--primary)]'
                        : 'font-medium text-[var(--secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--primary)]'
                    }`}
                  >
                    <span className="w-4 h-4 flex items-center justify-center flex-shrink-0">
                      {kat.ikon}
                    </span>
                    <span className="flex-1 text-left truncate">{kat.label}</span>
                    {kat.badge > 0 && (
                      <span className={`text-[11px] px-1.5 py-0.5 leading-none rounded-full font-mono font-semibold tabular-nums ${kat.badgeKelas}`}>
                        {kat.badge}
                      </span>
                    )}
                    {isItemActive && kat.badge === 0 && (
                      <span className="w-1.5 h-1.5 rounded-full bg-[#2383e2] flex-shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      );
    })}
    </div>

    {keadaan.tambah && (
      <input
        autoFocus
        value={keadaan.namaBaru}
        onChange={(e) => keadaan.setNamaBaru(e.target.value)}
        onBlur={() => {
          if (keadaan.namaBaru.trim()) onSimpanBaru();
          else keadaan.setTambah(false);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onSimpanBaru();
          if (e.key === 'Escape') keadaan.setTambah(false);
        }}
        placeholder="Nama bagian / lokasi baru…"
        aria-label="Nama bagian / lokasi baru"
        className="w-full mt-1 text-sm bg-[var(--bg-main)] border border-[var(--border-strong)] rounded-[6px] px-2.5 py-1 text-[var(--primary)] placeholder-[var(--muted)] focus:outline-none"
      />
    )}

    <div className="pt-2.5 mt-2.5 border-t border-[var(--border)]">
      <button
        type="button"
        onClick={() => onNavigateView?.('trash')}
        className={`w-full h-8 flex items-center gap-2 px-2 text-sm rounded-[6px] cursor-pointer transition-colors pressable-subtle ${
          currentView === 'trash'
            ? 'tactile-pill-active font-semibold text-[var(--primary)]'
            : 'font-medium text-[var(--secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--primary)]'
        }`}
      >
        <span className="w-4 h-4 flex items-center justify-center flex-shrink-0">
          <Trash2 size={14} strokeWidth={1.75} className={currentView === 'trash' ? 'text-[#2383e2]' : 'text-[var(--muted)]'} />
        </span>
        <span className="flex-1 text-left truncate">Sampah &amp; Backup</span>
      </button>
    </div>
  </div>
);
