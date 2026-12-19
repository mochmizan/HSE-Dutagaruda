import React from 'react';
import { Trash2 } from 'lucide-react';
import { ConfirmModal } from '@/components/ui';

export type CakupanHapus = 'UNIT' | 'BULAN';

interface InspectionModalFooterProps {
  adaUnit: boolean;
  adaInspeksi: boolean;
  menghapusBulan: boolean;
  menghapusUnit: boolean;
  terbit: boolean;
  menerbitkan: boolean;
  membatalkanTerbit: boolean;
  idRekam: string | null;
  onMintaKonfirmasi: (cakupan: CakupanHapus) => void;
  onBatalkanTerbit: () => void;
}

export const InspectionModalFooter: React.FC<InspectionModalFooterProps> = ({
  adaUnit,
  adaInspeksi,
  menghapusBulan,
  menghapusUnit,
  terbit,
  menerbitkan,
  membatalkanTerbit,
  idRekam,
  onMintaKonfirmasi,
  onBatalkanTerbit,
}) => (
  <div className="pt-3 border-t border-[var(--border)] flex items-center justify-between">
    <div className="flex items-center gap-4">
      {adaUnit && (
        <button
          type="button"
          onClick={() => onMintaKonfirmasi('UNIT')}
          disabled={menghapusBulan || menghapusUnit}
          className="inline-flex items-center gap-1.5 text-[11px] font-medium text-red-600 dark:text-red-400 hover:underline pressable cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:no-underline"
        >
          <Trash2 size={12} /> {menghapusUnit ? 'Menghapus…' : 'Hapus unit'}
        </button>
      )}
      {adaInspeksi && (
        <button
          type="button"
          onClick={() => onMintaKonfirmasi('BULAN')}
          disabled={menghapusBulan || menghapusUnit}
          className="text-[11px] font-medium text-[var(--muted)] hover:text-[var(--secondary)] hover:underline pressable cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:no-underline"
        >
          {menghapusBulan ? 'Mengosongkan…' : 'Kosongkan bulan ini'}
        </button>
      )}
    </div>

    <div className="flex items-center gap-2">
      {terbit ? (
        <button
          type="button"
          disabled={membatalkanTerbit || !idRekam}
          aria-busy={membatalkanTerbit}
          onClick={onBatalkanTerbit}
          className="px-4 py-1.5 rounded-[4px] border border-[#2f80ed]/40 bg-[#2f80ed]/10 text-[#2f80ed] hover:bg-[#2f80ed]/20 text-xs font-semibold shadow-xs cursor-pointer pressable disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {membatalkanTerbit ? 'Membatalkan…' : 'Edit'}
        </button>
      ) : (
        <button
          type="submit"
          disabled={menerbitkan}
          aria-busy={menerbitkan}
          className="px-4 py-1.5 rounded-[4px] bg-[#2f80ed] hover:bg-[#2b77d4] text-white text-xs font-semibold shadow-xs cursor-pointer pressable disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {menerbitkan ? 'Menerbitkan…' : 'Terbitkan'}
        </button>
      )}
    </div>
  </div>
);

interface InspectionDeleteConfirmationProps {
  konfirmasi: CakupanHapus | null;
  unitLabel: string;
  onTutup: () => void;
  onKonfirmasi: (cakupan: CakupanHapus) => void;
}

export const InspectionDeleteConfirmation: React.FC<InspectionDeleteConfirmationProps> = ({
  konfirmasi,
  unitLabel,
  onTutup,
  onKonfirmasi,
}) => (
  <ConfirmModal
    isOpen={konfirmasi !== null}
    title={konfirmasi === 'BULAN' ? 'Kosongkan Inspeksi Bulan Ini' : 'Hapus Unit'}
    message={
      konfirmasi === 'BULAN'
        ? `Rekaman inspeksi ${unitLabel} bulan ini beserta seluruh fotonya akan dihapus. Unitnya tetap ada dan kembali “Belum Dimulai”. Lanjutkan?`
        : `Unit ${unitLabel} beserta seluruh rekaman inspeksi dan fotonya akan dihapus permanen. Lanjutkan?`
    }
    confirmLabel="Ya, hapus"
    accent="#eb5757"
    requireText="HAPUS"
    onClose={onTutup}
    onConfirm={() => {
      const mode = konfirmasi;
      onTutup();
      onKonfirmasi(mode ?? 'UNIT');
    }}
  />
);
