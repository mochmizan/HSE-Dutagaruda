import React, { useState } from 'react';
import { ArchiveRestore, Loader2, RotateCcw, Trash2 } from 'lucide-react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { TombolPerluas } from '@/features/navigation';
import { useKonteksLokasi } from '@/features/konteksLokasi';
import { formatIndonesianDate } from '@/lib/dates';
import {
  gagal,
  useHapusPermanenSampah,
  usePulihkanSampah,
  useSampah,
} from '@/services/api/queries';
import type { ApiItemSampah, ApiTrashEntityType } from '@/services/api/klien';

interface TrashPageProps {
  isCollapsed?: boolean;
  onToggleCollapsed?: () => void;
}

interface KategoriBadge {
  kategori: 'APAR' | 'Hydrant' | 'P3K' | 'Patroli' | 'Zona' | 'Lokasi';
  jenis: string;
  kelas: string;
}

const BADGE_KATEGORI: Record<ApiTrashEntityType, KategoriBadge> = {
  apar_unit: {
    kategori: 'APAR',
    jenis: 'Unit APAR',
    kelas: 'bg-[#f2994a]/15 text-[#c97423] dark:text-[#f2994a]',
  },
  apar_inspection: {
    kategori: 'APAR',
    jenis: 'Inspeksi APAR',
    kelas: 'bg-[#f2994a]/15 text-[#c97423] dark:text-[#f2994a]',
  },
  hydrant_unit: {
    kategori: 'Hydrant',
    jenis: 'Unit Hydrant',
    kelas: 'bg-red-500/15 text-red-700 dark:text-red-400',
  },
  hydrant_inspection: {
    kategori: 'Hydrant',
    jenis: 'Inspeksi Hydrant',
    kelas: 'bg-red-500/15 text-red-700 dark:text-red-400',
  },
  p3k_box: {
    kategori: 'P3K',
    jenis: 'Kotak P3K',
    kelas: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
  },
  p3k_inspection: {
    kategori: 'P3K',
    jenis: 'Inspeksi P3K',
    kelas: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
  },
  patrol_finding: {
    kategori: 'Patroli',
    jenis: 'Temuan Patroli',
    kelas: 'bg-sky-500/15 text-sky-700 dark:text-sky-400',
  },
  zone: {
    kategori: 'Zona',
    jenis: 'Zona Lokasi',
    kelas: 'bg-violet-500/15 text-violet-700 dark:text-violet-400',
  },
  site: {
    kategori: 'Lokasi',
    jenis: 'Lokasi',
    kelas: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-400',
  },
};

function formatWaktuHapus(iso: string): string {
  const tanggal = formatIndonesianDate(iso);
  if (!tanggal) return iso;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return tanggal;
  const jam = String(d.getHours()).padStart(2, '0');
  const menit = String(d.getMinutes()).padStart(2, '0');
  return `${tanggal}, ${jam}:${menit}`;
}

export const TrashPage: React.FC<TrashPageProps> = ({
  isCollapsed = false,
  onToggleCollapsed,
}) => {
  const lokasi = useKonteksLokasi();
  const sampah = useSampah();
  const pulihkan = usePulihkanSampah();
  const hapusPermanen = useHapusPermanenSampah();

  const [konfirmasiHapus, setKonfirmasiHapus] = useState<ApiItemSampah | null>(null);
  const [notifikasi, setNotifikasi] = useState<{
    jenis: 'sukses' | 'galat';
    teks: string;
  } | null>(null);

  const items = sampah.data ?? [];

  const tanganiPulihkan = (item: ApiItemSampah) => {
    setNotifikasi(null);
    pulihkan.mutate(item.id, {
      onSuccess: () => {
        setNotifikasi({
          jenis: 'sukses',
          teks: `"${item.label}" berhasil dipulihkan beserta data dan fotonya.`,
        });
      },
      onError: (err) => {
        setNotifikasi({
          jenis: 'galat',
          teks: gagal(err),
        });
      },
    });
  };

  const tanganiHapusPermanen = (item: ApiItemSampah) => {
    setNotifikasi(null);
    hapusPermanen.mutate(item.id, {
      onSuccess: () => {
        setNotifikasi({
          jenis: 'sukses',
          teks: `"${item.label}" telah dihapus secara permanen.`,
        });
      },
      onError: (err) => {
        setNotifikasi({
          jenis: 'galat',
          teks: gagal(err),
        });
      },
    });
  };

  return (
    <main className="flex-1 flex flex-col h-screen overflow-y-auto px-6 py-4 bg-[var(--bg-main)]">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 mb-4 border-b border-[var(--border)]">
        <div className="flex flex-col space-y-1.5">
          <div className="flex items-center gap-2 text-xs">
            {isCollapsed && onToggleCollapsed && <TombolPerluas onKlik={onToggleCollapsed} />}
            <span className="text-[var(--primary)] font-medium">{lokasi.namaProyek}</span>
            <span className="text-[var(--muted)]">•</span>
            <span className="text-[#2383e2] font-semibold">Sampah &amp; Backup</span>
          </div>
          <div className="flex items-center gap-2.5 pt-0.5">
            <h1 className="text-lg font-bold text-[var(--primary)] tracking-tight flex items-center gap-2">
              <ArchiveRestore size={18} className="text-[#2383e2]" />
              <span>Sampah &amp; Backup</span>
            </h1>
            <span className="text-xs px-2 py-0.5 rounded-full font-mono font-semibold tabular-nums bg-[var(--bg-hover)] text-[var(--secondary)]">
              {items.length} item
            </span>
          </div>
          <p className="text-xs text-[var(--muted)]">
            Data unit, inspeksi, foto patroli, dan zona yang dihapus disimpan selama 30 hari sebelum kedaluwarsa.
          </p>
        </div>
      </div>

      {notifikasi && (
        <div
          className={`mb-4 px-3.5 py-2.5 rounded-[6px] border text-xs flex items-center justify-between gap-3 ${
            notifikasi.jenis === 'sukses'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-300'
          }`}
        >
          <span>{notifikasi.teks}</span>
          <button
            type="button"
            onClick={() => setNotifikasi(null)}
            className="text-xs font-semibold underline cursor-pointer shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {sampah.isPending ? (
        <div className="flex-1 flex items-center justify-center gap-2 text-xs text-[var(--muted)] py-16">
          <Loader2 size={14} className="animate-spin" />
          <span>Memuat daftar sampah…</span>
        </div>
      ) : sampah.isError ? (
        <div className="p-4 rounded-[8px] border border-red-500/30 bg-red-500/10 text-xs text-red-700 dark:text-red-300">
          Gagal memuat data sampah: {gagal(sampah.error)}
        </div>
      ) : items.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center py-16 px-4 border border-dashed border-[var(--border)] rounded-[8px] bg-[var(--bg-sidebar)]/40">
          <div className="w-10 h-10 rounded-full bg-[var(--bg-hover)] flex items-center justify-center mb-3 text-[var(--muted)]">
            <Trash2 size={18} />
          </div>
          <p className="text-sm font-semibold text-[var(--primary)]">Tempat sampah kosong</p>
          <p className="text-xs text-[var(--muted)] mt-1 max-w-sm">
            Unit, inspeksi, foto temuan patroli, atau zona yang dihapus akan muncul di sini sehingga dapat dipulihkan kapan saja dalam 30 hari.
          </p>
        </div>
      ) : (
        <div className="border border-[var(--border)] rounded-[8px] overflow-hidden bg-[var(--bg-main)]">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--bg-sidebar)]/70 text-xs font-semibold text-[var(--muted)] uppercase tracking-wider">
                  <th className="px-4 py-2.5">Kategori</th>
                  <th className="px-4 py-2.5">Item</th>
                  <th className="px-4 py-2.5">Dihapus Oleh</th>
                  <th className="px-4 py-2.5">Tanggal Hapus</th>
                  <th className="px-4 py-2.5">Kedaluwarsa</th>
                  <th className="px-4 py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {items.map((item) => {
                  const badge = BADGE_KATEGORI[item.entityType] ?? {
                    kategori: 'Zona' as const,
                    jenis: item.entityType,
                    kelas: 'bg-[var(--bg-hover)] text-[var(--secondary)]',
                  };
                  const sedangPulihkan =
                    pulihkan.isPending && pulihkan.variables === item.id;
                  const sedangHapus =
                    hapusPermanen.isPending && hapusPermanen.variables === item.id;

                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-[var(--bg-hover)]/60 transition-colors"
                    >
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold uppercase tracking-wide ${badge.kelas}`}
                        >
                          {badge.kategori}
                        </span>
                      </td>
                      <td className="px-4 py-3 min-w-[200px]">
                        <div className="font-semibold text-[var(--primary)]">
                          {item.label}
                        </div>
                        <div className="text-xs text-[var(--muted)]">
                          {badge.jenis}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-[var(--secondary)]">
                        {item.deletedBy}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-[var(--secondary)] tabular-nums">
                        {formatWaktuHapus(item.deletedAt)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-[var(--muted)] tabular-nums">
                        {formatIndonesianDate(item.expiresAt)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={sedangPulihkan || sedangHapus}
                            onClick={() => tanganiPulihkan(item)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-[4px] bg-[#2383e2] text-white hover:brightness-95 pressable cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {sedangPulihkan ? (
                              <Loader2 size={12} className="animate-spin" />
                            ) : (
                              <RotateCcw size={12} />
                            )}
                            <span>Pulihkan</span>
                          </button>
                          <button
                            type="button"
                            disabled={sedangPulihkan || sedangHapus}
                            onClick={() => setKonfirmasiHapus(item)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-[4px] border border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-500/10 pressable cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {sedangHapus ? (
                              <Loader2 size={12} className="animate-spin" />
                            ) : (
                              <Trash2 size={12} />
                            )}
                            <span>Hapus Permanen</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={konfirmasiHapus !== null}
        title="Hapus Permanen?"
        message={
          konfirmasiHapus
            ? `Item "${konfirmasiHapus.label}" beserta seluruh foto terkait akan dihapus secara permanen dan tidak dapat dipulihkan lagi.`
            : ''
        }
        confirmLabel="Hapus Permanen"
        accent="#dc2626"
        onClose={() => setKonfirmasiHapus(null)}
        onConfirm={() => {
          if (konfirmasiHapus) tanganiHapusPermanen(konfirmasiHapus);
        }}
      />
    </main>
  );
};
