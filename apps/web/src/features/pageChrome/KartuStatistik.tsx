import React from 'react';

type NadaKartu = 'netral' | 'aksen' | 'hijau' | 'amber';

interface KartuStatistikProps {
  nada: NadaKartu;
  judul: string;
  nilai: number;
  satuan?: string;
  /** Baris kedua di bawah angka, mis. jumlah zona. */
  rincian?: string;
  /** Lencana kecil di kanan judul, mis. `Lengkap` / `Prioritas`. */
  lencana?: string;
  /** Kaki kartu di atas garis pemisah. */
  kaki?: string;
  ikon?: React.ReactNode;
  /** Warna aksen untuk `nada="aksen"`; wajib bila nada aksen. */
  aksen?: string;
  /** Isi tambahan di bawah angka — dipakai saat kartu melebar (mis. bilah progres). */
  isi?: React.ReactNode;
}

const KELAS_WADAH: Record<NadaKartu, string> = {
  netral: 'tactile-card',
  aksen: 'tactile-card',
  hijau: 'tactile-card',
  amber: 'tactile-card',
};

const KELAS_LENCANA: Record<NadaKartu, string> = {
  netral: 'bg-[var(--bg-well)] text-[var(--secondary)] border-[var(--border)]',
  hijau: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 border-emerald-500/25',
  amber: 'bg-amber-500/12 text-amber-700 dark:text-amber-400 border-amber-500/25',
  aksen: 'text-white border-transparent',
};

const KELAS_ANGKA: Record<NadaKartu, string> = {
  netral: 'text-[var(--primary)]',
  hijau: 'text-emerald-600 dark:text-emerald-400',
  amber: 'text-amber-600 dark:text-amber-400',
  aksen: '',
};

const KELAS_JUDUL: Record<NadaKartu, string> = {
  netral: 'text-[var(--secondary)]',
  hijau: 'text-emerald-700 dark:text-emerald-400',
  amber: 'text-amber-700 dark:text-amber-400',
  aksen: '',
};

const KELAS_IKON: Record<NadaKartu, string> = {
  netral: 'bg-[var(--bg-well)] border-[var(--border)] text-[var(--secondary)]',
  hijau: 'bg-emerald-500/12 border-emerald-500/20 text-emerald-600 dark:text-emerald-400',
  amber: 'bg-amber-500/12 border-amber-500/20 text-amber-600 dark:text-amber-400',
  aksen: 'border-transparent',
};

const KELAS_KAKI: Record<NadaKartu, string> = {
  netral: 'text-[var(--muted)] border-[var(--border)]',
  hijau: 'text-emerald-700 dark:text-emerald-400 border-[var(--border)]',
  amber: 'text-amber-700 dark:text-amber-400 border-[var(--border)]',
  aksen: 'border-[var(--border)]',
};

/**
 * Satu kartu statistik untuk halaman inspeksi.
 *
 * Permukaan taktil seragam tanpa gradien bising: hierarki datang dari
 * kontras angka tabular, aksen ikon/lencana, dan elevasi kartu.
 */
export const KartuStatistik: React.FC<KartuStatistikProps> = ({
  nada,
  judul,
  nilai,
  satuan = 'Unit',
  rincian,
  lencana,
  kaki,
  ikon,
  aksen,
  isi,
}) => {
  const gayaIkon =
    nada === 'aksen' && aksen
      ? { backgroundColor: `${aksen}1a`, color: aksen, borderColor: `${aksen}33` }
      : undefined;

  const gayaJudul = nada === 'aksen' && aksen ? { color: aksen } : undefined;
  const gayaAngka = nada === 'aksen' && aksen ? { color: aksen } : undefined;
  const gayaLencana = nada === 'aksen' && aksen ? { backgroundColor: aksen } : undefined;
  const gayaKaki = nada === 'aksen' && aksen ? { color: aksen } : undefined;

  return (
    <div
      className={`p-3.5 flex flex-col justify-between ${KELAS_WADAH[nada]}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {ikon && (
            <span
              className={`w-6 h-6 rounded-[6px] border grid place-items-center text-xs leading-none flex-shrink-0 ${KELAS_IKON[nada]}`}
              style={gayaIkon}
            >
              {ikon}
            </span>
          )}
          <span
            className={`text-[11px] uppercase tracking-wider font-semibold truncate ${KELAS_JUDUL[nada]}`}
            style={gayaJudul}
          >
            {judul}
          </span>
        </div>
        {lencana && (
          <span
            className={`text-[11px] font-semibold px-2 py-0.5 leading-none rounded-full border flex-shrink-0 ${KELAS_LENCANA[nada]}`}
            style={gayaLencana}
          >
            {lencana}
          </span>
        )}
      </div>

      <div className="mt-3">
        <div className="flex items-baseline gap-1.5">
          <span
            className={`text-[28px] leading-none font-semibold tracking-tight tabular-nums ${KELAS_ANGKA[nada]}`}
            style={gayaAngka}
          >
            {nilai}
          </span>
          <span className="text-xs font-medium text-[var(--muted)]">{satuan}</span>
        </div>
        {rincian && (
          <p className="mt-1.5 text-xs text-[var(--secondary)] tabular-nums">{rincian}</p>
        )}
        {isi}
      </div>

      {kaki && (
        <div
          className={`mt-3 pt-2 border-t text-xs font-medium ${KELAS_KAKI[nada]}`}
          style={gayaKaki}
        >
          {kaki}
        </div>
      )}
    </div>
  );
};
