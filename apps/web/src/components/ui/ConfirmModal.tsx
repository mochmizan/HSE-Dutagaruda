import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useDismiss, closeOnBackdrop } from './useDismiss';

/** Shared confirm modal. Esc + backdrop always close. */
interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  accent: string;
  /** Jika diisi (mis. "HAPUS"), pengguna wajib mengetik teks ini untuk mengaktifkan tombol konfirmasi. */
  requireText?: string;
  onClose: () => void;
  onConfirm: () => void;
}

/**
 * Konfirmasi di atas modal lain.
 *
 * Wajib lewat portal ke `document.body`. Panel induk memakai `.emil-modal`,
 * yang menganimasikan `transform: scale(1)`; elemen bertransformasi menjadi
 * containing block untuk `position: fixed`, jadi tanpa portal backdrop
 * konfirmasi ini menyusut mengikuti panel induk (bukan viewport) dan muncul
 * sebagai kotak abu-abu yang salah tempat.
 *
 * `escKey="escape-only"`: Esc hanya menutup lapisan ini, bukan modal induk.
 */
export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  message,
  confirmLabel,
  accent,
  requireText,
  onClose,
  onConfirm,
}) => {
  const [typed, setTyped] = useState('');
  const confirmInputRef = useRef<HTMLInputElement | null>(null);
  useDismiss(isOpen, onClose, 'escape-only');

  useEffect(() => {
    if (isOpen) {
      setTyped('');
      if (typeof window !== 'undefined' && window.matchMedia('(pointer: fine)').matches) {
        requestAnimationFrame(() => confirmInputRef.current?.focus());
      }
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const expected = requireText?.trim();
  const isReady = !expected || typed.trim().toUpperCase() === expected.toUpperCase();

  const submitConfirm = () => {
    if (!isReady) return;
    onConfirm();
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/45 backdrop-blur-[2px] select-none"
      onMouseDown={(e) => closeOnBackdrop(e, onClose)}
    >
      <div
        className="w-full max-w-sm bg-[var(--bg-modal)] rounded-[12px] shadow-[var(--shadow-popover)] overflow-hidden emil-modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-[var(--border)] bg-[var(--bg-modal)]">
          <h2 className="text-sm font-semibold text-[var(--primary)]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="w-7 h-7 rounded-[6px] flex items-center justify-center text-[var(--muted)] hover:text-[var(--primary)] hover:bg-[var(--bg-hover)] pressable cursor-pointer transition-colors"
          >
            <X size={15} strokeWidth={1.75} />
          </button>
        </div>
        <div className="px-4 py-4 space-y-3">
          <p className="text-sm text-[var(--secondary)] leading-relaxed">{message}</p>
          {expected && (
            <label className="block space-y-1.5">
              <span className="block text-xs font-medium text-[var(--secondary)]">
                Ketik{' '}
                <span className="font-mono font-bold text-red-600 dark:text-red-400">
                  {expected}
                </span>{' '}
                untuk mengonfirmasi:
              </span>
              <input
                ref={confirmInputRef}
                type="text"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    submitConfirm();
                  }
                }}
                placeholder={expected}
                className="w-full h-9 px-3 text-sm font-mono uppercase rounded-[6px] tactile-well text-[var(--primary)] focus:outline-none focus:border-red-500 transition-colors"
              />
            </label>
          )}
        </div>
        <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-[var(--border)] bg-[var(--bg-sidebar)]/40">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3 text-xs font-medium text-[var(--primary)] tactile-btn rounded-[6px] pressable cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={!isReady}
            onClick={submitConfirm}
            style={{ backgroundColor: accent }}
            className="h-8 px-3.5 text-xs font-semibold text-white rounded-[6px] shadow-[var(--shadow-button)] hover:brightness-95 pressable cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};
