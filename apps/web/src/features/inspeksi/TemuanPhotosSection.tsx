import React, { useEffect, useState } from 'react';
import { Camera, Check, ChevronLeft, ChevronRight, ImagePlus, Trash2 } from 'lucide-react';
import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { FileFotoButton } from '@/components/ui';
import type { FotoTampil, OrientasiFoto } from '@/services/api/queries';

const OPSI_ORIENTASI: ReadonlyArray<{ nilai: OrientasiFoto; label: string }> = [
  { nilai: 'auto', label: 'Auto' },
  { nilai: 'horizontal', label: 'Horizontal' },
  { nilai: 'vertical', label: 'Vertikal' },
];

function kelasGambarOrientasi(orientation: OrientasiFoto): string {
  if (orientation === 'horizontal') {
    return 'w-[240px] h-[165px] max-w-full object-cover rounded-[3px] image-outline';
  }
  if (orientation === 'vertical') {
    return 'w-[150px] h-[210px] max-w-full object-cover rounded-[3px] image-outline';
  }
  return 'max-h-[250px] w-auto object-contain rounded-[3px] image-outline';
}

export function formatWaktuSekarang(): string {
  return format(new Date(), "dd MMM yyyy · HH:mm:ss 'WIB'", { locale: idLocale });
}

interface TemuanPhotosSectionProps {
  temuanFoto: FotoTampil[];
  mengunggah: boolean;
  terbit: boolean;
  altFallback?: string;
  onUnggahTemuan: (files: File[], caption: string, timestamp: string) => void;
  onHapusFoto: (fotoId: string) => void;
  onUbahCaptionFoto?: (fotoId: string, caption: string) => void;
  onUbahOrientasiFoto?: (fotoId: string, orientation: OrientasiFoto) => void;
}

export const TemuanPhotosSection: React.FC<TemuanPhotosSectionProps> = ({
  temuanFoto,
  mengunggah,
  terbit,
  altFallback = 'Foto temuan',
  onUnggahTemuan,
  onHapusFoto,
  onUbahCaptionFoto,
  onUbahOrientasiFoto,
}) => {
  const [temuanIndex, setTemuanIndex] = useState(0);
  const [editCaption, setEditCaption] = useState('');

  const safeIndex = temuanFoto.length > 0 ? Math.min(temuanIndex, temuanFoto.length - 1) : 0;
  const activeTemuan = temuanFoto[safeIndex] ?? null;

  useEffect(() => {
    setEditCaption(activeTemuan?.caption ?? '');
  }, [activeTemuan?.id, activeTemuan?.caption]);

  const handlePrevTemuan = () => {
    if (temuanFoto.length <= 1) return;
    setTemuanIndex((prev) => (prev <= 0 ? temuanFoto.length - 1 : prev - 1));
  };

  const handleNextTemuan = () => {
    if (temuanFoto.length <= 1) return;
    setTemuanIndex((prev) => (prev >= temuanFoto.length - 1 ? 0 : prev + 1));
  };

  const handleUploadTemuan = (files: File[]) => {
    const ts = formatWaktuSekarang();
    onUnggahTemuan(files, '', ts);
    setTemuanIndex(temuanFoto.length);
  };

  return (
    <div className="rounded-[5px] border border-amber-500/35 bg-[var(--bg-main)] p-2.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-bold text-[var(--primary)] flex items-center gap-1.5">
            <ImagePlus size={13} className="text-amber-600 dark:text-amber-400" />
            <span>Temuan</span>
            <span className="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 tabular-nums">
              {temuanFoto.length} foto
            </span>
          </p>
          <p className="text-[10px] text-[var(--muted)]">
            Unggah satu atau beberapa foto temuan beserta komentarnya (ditampilkan di Bagian B halaman cetak).
          </p>
        </div>
        {!terbit && (
          <FileFotoButton
            sibuk={mengunggah}
            multiple
            label="Unggah Temuan"
            onFiles={handleUploadTemuan}
          />
        )}
      </div>

      {!activeTemuan ? (
        <div className="rounded-[5px] border border-dashed border-[var(--border-strong)] py-4 px-2 flex flex-col items-center justify-center text-center text-[10px] text-[var(--muted)] gap-1">
          <Camera size={16} className="opacity-50" />
          <span>Belum ada foto temuan untuk unit ini</span>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="relative rounded-[5px] border border-[var(--border)] bg-[var(--bg-sidebar)]/40 p-1.5">
            <div className="relative flex items-center justify-center min-h-[160px] max-h-[260px] overflow-hidden rounded-[3px] bg-black/5 dark:bg-black/25">
              <img
                src={activeTemuan.url}
                alt={activeTemuan.caption || altFallback}
                className={kelasGambarOrientasi(activeTemuan.orientation ?? 'auto')}
              />
              {temuanFoto.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={handlePrevTemuan}
                    aria-label="Foto temuan sebelumnya"
                    className="absolute left-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-black/65 hover:bg-black/80 text-white flex items-center justify-center cursor-pointer transition-[transform,background-color] duration-150 ease-out active:scale-[0.97]"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={handleNextTemuan}
                    aria-label="Foto temuan berikutnya"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-black/65 hover:bg-black/80 text-white flex items-center justify-center cursor-pointer transition-[transform,background-color] duration-150 ease-out active:scale-[0.97]"
                  >
                    <ChevronRight size={16} />
                  </button>
                </>
              )}
              {!terbit && (
                <button
                  type="button"
                  onClick={() => onHapusFoto(activeTemuan.id)}
                  title="Hapus foto temuan"
                  className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/65 text-white/90 hover:text-red-400 flex items-center justify-center cursor-pointer"
                >
                  <Trash2 size={11} />
                </button>
              )}
            </div>

            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5 text-[10px] text-[var(--muted)] font-mono tabular-nums px-1">
              <span>
                Foto Temuan {safeIndex + 1} / {temuanFoto.length}
              </span>
              <div className="flex items-center gap-1.5">
                {!terbit && onUbahOrientasiFoto && (
                  <div
                    role="group"
                    aria-label="Orientasi foto temuan"
                    className="no-print inline-flex items-center rounded-[4px] border border-[var(--border)] bg-[var(--bg-main)] p-0.5 font-sans"
                  >
                    {OPSI_ORIENTASI.map((opsi) => {
                      const aktif = (activeTemuan.orientation ?? 'auto') === opsi.nilai;
                      return (
                        <button
                          key={opsi.nilai}
                          type="button"
                          onClick={() => onUbahOrientasiFoto(activeTemuan.id, opsi.nilai)}
                          className={`px-1.5 py-0.5 text-[10px] font-medium rounded-[3px] cursor-pointer transition-colors ${
                            aktif
                              ? 'bg-amber-500 text-white'
                              : 'text-[var(--secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--primary)]'
                          }`}
                        >
                          {opsi.label}
                        </button>
                      );
                    })}
                  </div>
                )}
                {temuanFoto.length > 1 && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={handlePrevTemuan}
                      className="px-1.5 py-0.5 rounded border border-[var(--border)] bg-[var(--bg-main)] hover:bg-[var(--bg-hover)] text-[var(--primary)] cursor-pointer"
                    >
                      &lt;
                    </button>
                    <button
                      type="button"
                      onClick={handleNextTemuan}
                      className="px-1.5 py-0.5 rounded border border-[var(--border)] bg-[var(--bg-main)] hover:bg-[var(--bg-hover)] text-[var(--primary)] cursor-pointer"
                    >
                      &gt;
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {terbit || !onUbahCaptionFoto ? (
            <p className="text-[11px] text-[var(--secondary)] px-1 break-words">
              <span className="font-semibold text-[var(--primary)]">Komentar: </span>
              {activeTemuan.caption || '–'}
            </p>
          ) : (
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={editCaption}
                onChange={(e) => setEditCaption(e.target.value)}
                placeholder="Komentar foto temuan ini…"
                className="flex-1 text-[11px] px-2 py-1.5 rounded-[4px] border border-[var(--border)] bg-[var(--bg-main)] text-[var(--primary)] placeholder-[var(--muted)] focus:outline-none focus:border-amber-500"
              />
              <button
                type="button"
                disabled={editCaption.trim() === (activeTemuan.caption ?? '').trim()}
                onClick={() => onUbahCaptionFoto(activeTemuan.id, editCaption.trim())}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-[4px] bg-amber-500 hover:bg-amber-600 text-white cursor-pointer pressable disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Check size={11} />
                <span>Simpan</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
