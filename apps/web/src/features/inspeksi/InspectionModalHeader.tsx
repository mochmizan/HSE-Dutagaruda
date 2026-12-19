import React from 'react';
import { X } from 'lucide-react';
import { formatIndonesianMonthYear } from '../../lib/dates';

const AKSEN_KELAS = {
  apar: 'bg-[#f2994a]/15 text-[#f2994a]',
  hydrant: 'bg-[#eb5757]/15 text-[#eb5757]',
} as const;

export type AksenHeaderInspeksi = keyof typeof AKSEN_KELAS;

interface InspectionModalHeaderProps {
  kode: string;
  zoneName: string;
  period: string;
  terbit: boolean;
  aksen: AksenHeaderInspeksi;
  ikon: React.ReactNode;
  subjudul: string;
  onClose: () => void;
}

export const InspectionModalHeader: React.FC<InspectionModalHeaderProps> = ({
  kode,
  zoneName,
  period,
  terbit,
  aksen,
  ikon,
  subjudul,
  onClose,
}) => {
  const kelasAksen = AKSEN_KELAS[aksen];
  return (
    <div className="p-4 border-b border-[var(--border)] flex items-center justify-between bg-[var(--bg-sidebar)]">
      <div className="flex items-center gap-2.5">
        <span className={`w-8 h-8 rounded-[4px] ${kelasAksen} flex items-center justify-center text-base font-bold`}>
          {ikon}
        </span>
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-[var(--primary)] tracking-tight tabular-nums">
              Formulir Pemeriksaan: {kode}
            </h3>
            <span className={`px-1.5 py-0.2 rounded text-[10px] font-semibold ${kelasAksen}`}>
              {zoneName}
            </span>
            {terbit && (
              <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                Terbit
              </span>
            )}
          </div>
          <p className="text-[11px] text-[var(--muted)]">
            Periode: {formatIndonesianMonthYear(`${period}-01`)} · {subjudul}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onClose}
        className="w-7 h-7 rounded-[4px] flex items-center justify-center text-[var(--muted)] hover:text-[var(--primary)] hover:bg-[var(--bg-hover)] cursor-pointer pressable"
      >
        <X size={16} />
      </button>
    </div>
  );
};
