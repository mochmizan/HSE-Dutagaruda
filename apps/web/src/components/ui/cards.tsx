import React from 'react';
import { Camera, Trash2 } from 'lucide-react';
import type { OrientasiFoto } from '@/services/api/klien';

/** Shared photo card: 4/5 frame, caption, hover-delete, print-clean. */
interface PhotoCardProps {
  imageUrl: string;
  caption: string;
  orientation?: OrientasiFoto;
  captionSlot?: React.ReactNode;
  onDelete?: () => void;
  deleteTitle?: string;
}

function kelasBingkaiFoto(orientation: OrientasiFoto): string {
  if (orientation === 'horizontal') return 'aspect-[16/11]';
  if (orientation === 'vertical') return 'aspect-[5/7] max-w-[260px] mx-auto';
  return 'aspect-[4/5]';
}

export const PhotoCard: React.FC<PhotoCardProps> = ({
  imageUrl,
  caption,
  orientation = 'auto',
  captionSlot,
  onDelete,
  deleteTitle = 'Hapus foto',
}) => (
  <div className="group relative flex flex-col justify-between w-full h-full tactile-card p-3.5 transition-shadow duration-150 ease-[var(--ease-out)] hover:shadow-[var(--shadow-popover)] print:border-none print:p-0 print:bg-transparent print:break-inside-avoid print:shadow-none">
    <div
      className={`w-full ${kelasBingkaiFoto(orientation)} overflow-hidden rounded-[6px] bg-[var(--bg-well)] relative print:border-none print:rounded-none print:bg-transparent print:aspect-auto print:max-w-none print:max-h-[290px] print:flex print:items-center print:justify-center`}
    >
      {imageUrl ? (
        <img
          src={imageUrl}
          alt={caption}
          className="w-full h-full object-cover object-center image-outline rounded-[6px] transition-transform duration-300 ease-[var(--ease-out)] group-hover:scale-[1.02] print:w-auto print:max-h-[280px] print:object-contain print:mx-auto print:outline-none print:rounded-none"
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-[var(--muted)]">
          <Camera size={28} strokeWidth={1.5} className="opacity-50" />
          <span className="text-[11px]">Foto menyusul</span>
        </div>
      )}
      {onDelete && (
        <button
          type="button"
          onClick={onDelete}
          aria-label={deleteTitle}
          className="no-print hit-expand absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-black/65 text-white/90 hover:text-red-400 hover:bg-black/90 opacity-100 pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity flex items-center justify-center cursor-pointer shadow-sm"
          title={deleteTitle}
        >
          <Trash2 size={13} />
        </button>
      )}
    </div>
    <div className="mt-4 mb-1 min-h-[40px] flex flex-col items-center justify-center text-center w-full px-2">
      {captionSlot ?? (
        <p className="text-xs sm:text-sm font-medium text-[var(--primary)] print:text-black print:text-xs print:font-normal leading-snug">
          {caption}
        </p>
      )}
    </div>
  </div>
);

/** Shared empty state. */
export const EmptyState: React.FC<{ icon: React.ReactNode; title: string; hint: string }> = ({ icon, title, hint }) => (
  <div className="p-8 rounded-[10px] border border-dashed border-[var(--border-strong)] bg-[var(--bg-elevated)]/60 text-center text-xs text-[var(--muted)] space-y-2">
    <div className="mx-auto opacity-60 flex justify-center">{icon}</div>
    <p className="font-semibold text-[var(--primary)]">{title}</p>
    <p className="text-xs text-[var(--secondary)]">{hint}</p>
  </div>
);
