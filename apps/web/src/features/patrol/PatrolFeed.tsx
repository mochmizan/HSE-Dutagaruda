import React, { useState } from 'react';
import { Camera, Check, Pencil, X } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { EmptyState, PhotoCard } from '@/components/ui';
import type { OrientasiFoto } from '@/services/api/klien';
import type { TemuanPatroliTampil } from '@/services/api/pemetaan-umpan';

const OPSI_ORIENTASI: ReadonlyArray<{ nilai: OrientasiFoto; label: string }> = [
  { nilai: 'auto', label: 'Auto' },
  { nilai: 'horizontal', label: 'Horizontal' },
  { nilai: 'vertical', label: 'Vertikal' },
];

interface PatrolFeedProps {
  /** Temuan bulan terpilih yang lolos saringan, terbaru dulu (diurutkan laman). */
  findings: TemuanPatroliTampil[];
  /** Jumlah temuan bulan terpilih sebelum saringan caption. */
  totalBulan: number;
  /** Laman membuka ConfirmModal; hapus nyata menunggu konfirmasi. */
  onHapus: (id: string) => void;
  onUbahCaption?: (id: string, caption: string) => Promise<void> | void;
  onUbahOrientasi?: (id: string, orientation: OrientasiFoto) => Promise<void> | void;
}

function fmtTanggal(iso: string): string {
  try {
    return format(parseISO(iso), 'd MMMM yyyy', { locale: idLocale });
  } catch {
    return iso || '–';
  }
}

/**
 * Umpan foto patroli: bahasa kartu yang sama dengan Section B Hydrant (grid
 * 2 kolom, kartu foto, hover-delete, print-clean) plus baris kepala
 * tanggal + lencana netral per kartu. Presentasional: pengurutan dan
 * penyaringan bulan hidup di laman.
 */
export const PatrolFeed: React.FC<PatrolFeedProps> = ({
  findings,
  totalBulan,
  onHapus,
  onUbahCaption,
  onUbahOrientasi,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftCaption, setDraftCaption] = useState('');
  const [menyimpanId, setMenyimpanId] = useState<string | null>(null);

  const mulaiEdit = (temuan: TemuanPatroliTampil) => {
    setEditingId(temuan.id);
    setDraftCaption(temuan.caption);
  };

  const batalEdit = () => {
    setEditingId(null);
    setDraftCaption('');
  };

  const simpanEdit = async (id: string) => {
    const bersih = draftCaption.trim();
    if (!bersih || !onUbahCaption) return;
    setMenyimpanId(id);
    try {
      await onUbahCaption(id, bersih);
      setEditingId(null);
      setDraftCaption('');
    } finally {
      setMenyimpanId(null);
    }
  };

  if (totalBulan === 0) {
    return (
      <div className="no-print">
        <EmptyState
          icon={<Camera size={24} />}
          title="Belum ada foto patroli"
          hint="Klik tombol “Tambah Foto” untuk menambah dokumentasi lapangan."
        />
      </div>
    );
  }

  if (findings.length === 0) {
    return (
      <div className="no-print">
        <EmptyState
          icon={<Camera size={24} />}
          title="Tidak ada foto yang cocok"
          hint="Ubah kata kunci pencarian atau pilih bulan lain."
        />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto w-full px-2 sm:px-4">
      <div
        className="grid grid-cols-1 sm:grid-cols-2 gap-y-10 sm:gap-y-12 print:max-w-none print:grid-cols-2 print:gap-x-24 print:gap-y-10"
        style={{ columnGap: 'clamp(3.5rem, 7vw, 6.5rem)' }}
      >
        {findings.map((temuan) => {
          const sedangEdit = editingId === temuan.id;
          const sedangSimpan = menyimpanId === temuan.id;
          return (
            <div
              key={temuan.id}
              className="flex flex-col items-center"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-full flex flex-wrap items-center justify-between gap-2 px-1 pb-2 print:px-0">
                <span className="text-[11px] font-semibold text-[var(--muted)] tabular-nums print:text-black">
                  {fmtTanggal(temuan.tanggal)}
                </span>
                <div className="flex items-center gap-1.5">
                  {onUbahOrientasi && (
                    <div
                      role="group"
                      aria-label="Orientasi foto patroli"
                      className="no-print inline-flex items-center rounded-[4px] border border-[var(--border)] bg-[var(--bg-main)] p-0.5"
                    >
                      {OPSI_ORIENTASI.map((opsi) => {
                        const aktif = (temuan.orientation ?? 'auto') === opsi.nilai;
                        return (
                          <button
                            key={opsi.nilai}
                            type="button"
                            onClick={() => void onUbahOrientasi(temuan.id, opsi.nilai)}
                            className={`px-1.5 py-0.5 text-[10px] font-medium rounded-[3px] cursor-pointer transition-colors ${
                              aktif
                                ? 'bg-[#2f80ed] text-white'
                                : 'text-[var(--secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--primary)]'
                            }`}
                          >
                            {opsi.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {onUbahCaption && !sedangEdit && (
                    <button
                      type="button"
                      onClick={() => mulaiEdit(temuan)}
                      title="Edit keterangan foto"
                      className="no-print inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium rounded-[3px] border border-[var(--border)] bg-[var(--bg-main)] hover:bg-[var(--bg-hover)] text-[var(--secondary)] hover:text-[var(--primary)] cursor-pointer transition-colors"
                    >
                      <Pencil size={10} />
                      <span>Edit</span>
                    </button>
                  )}
                  <span className="text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-[3px] border bg-[var(--bg-hover)] text-[var(--secondary)] border-[var(--border)] print:border-black print:text-black">
                    Tersimpan
                  </span>
                </div>
              </div>
              <PhotoCard
                imageUrl={temuan.photoUrl}
                caption={temuan.caption}
                orientation={temuan.orientation}
                captionSlot={
                  sedangEdit ? (
                    <div className="w-full space-y-2">
                      <p className="hidden print:block text-black text-xs font-normal leading-snug">
                        {temuan.caption}
                      </p>
                      <div className="no-print w-full space-y-1.5">
                        <input
                          type="text"
                          value={draftCaption}
                          onChange={(e) => setDraftCaption(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void simpanEdit(temuan.id);
                            } else if (e.key === 'Escape') {
                              e.preventDefault();
                              batalEdit();
                            }
                          }}
                          disabled={sedangSimpan}
                          autoFocus
                          aria-label="Edit keterangan foto patroli"
                          className="w-full text-xs px-2.5 py-1.5 rounded-[4px] border border-[var(--border)] bg-[var(--bg-sidebar)] text-[var(--primary)] placeholder-[var(--muted)] focus:outline-none focus:border-[#2f80ed] disabled:opacity-60"
                        />
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={batalEdit}
                            disabled={sedangSimpan}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-[4px] border border-[var(--border)] bg-[var(--bg-main)] hover:bg-[var(--bg-hover)] text-[var(--secondary)] cursor-pointer disabled:opacity-50"
                          >
                            <X size={11} />
                            <span>Batal</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void simpanEdit(temuan.id)}
                            disabled={sedangSimpan || !draftCaption.trim()}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-[4px] bg-[#2f80ed] hover:bg-[#2b77d4] text-white cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <Check size={11} />
                            <span>{sedangSimpan ? 'Menyimpan…' : 'Simpan'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : undefined
                }
                onDelete={() => onHapus(temuan.id)}
                deleteTitle="Hapus foto patroli"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
};
