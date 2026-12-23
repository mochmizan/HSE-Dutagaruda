import React, { useState } from 'react';
import { ShieldCheck, Loader2, AlertCircle } from 'lucide-react';
import { ApiError } from '@/services/api/client';
import { useMasuk } from './sesi';

export function formatPesanGagalMasuk(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 401 && err.statusText !== 'Session Missing') {
      return 'Email atau kata sandi salah. Coba lagi.';
    }
    const pesan = (err.data as { pesan?: unknown } | undefined)?.pesan;
    if (typeof pesan === 'string' && pesan.trim()) {
      return pesan;
    }
    return err.message || 'Gagal menghubungi server. Coba lagi.';
  }
  return 'Gagal menghubungi server. Coba lagi.';
}

/** Layar masuk — email + sandi, gaya Notion-Kit, label K3 Bahasa Indonesia. */
export const LoginScreen: React.FC = () => {
  const masuk = useMasuk();
  const [email, setEmail] = useState('');
  const [sandi, setSandi] = useState('');

  const kirim = (e: React.FormEvent) => {
    e.preventDefault();
    masuk.mutate({ email, sandi });
  };

  const pesanGagal = masuk.isError ? formatPesanGagalMasuk(masuk.error) : null;

  return (
    <div className="flex h-dvh w-screen items-center justify-center bg-[var(--bg-ground)] px-4 select-none">
      <div className="w-full max-w-[380px]">
        <div className="flex flex-col items-center gap-2.5 mb-6 text-center">
          <div className="w-11 h-11 rounded-[10px] bg-[var(--bg-elevated)] shadow-[var(--shadow-card)] text-[#eb5757] flex items-center justify-center">
            <ShieldCheck size={22} strokeWidth={2} />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-[var(--primary)] tracking-tight">
              Digitalisasi Inspeksi K3
            </h1>
            <p className="text-xs text-[var(--secondary)] mt-0.5">
              Masuk dengan akun petugas atau supervisor HSE
            </p>
          </div>
        </div>

        <form
          onSubmit={kirim}
          className="tactile-card rounded-[12px] p-6 space-y-4"
        >
          <div className="space-y-1.5">
            <label htmlFor="email" className="block text-xs font-medium text-[var(--secondary)]">
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@perusahaan.id"
              className="w-full h-10 px-3 text-sm tactile-well rounded-[6px] text-[var(--primary)] placeholder-[var(--muted)] focus:outline-none focus:border-[#2383e2] transition-colors tabular-nums"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="sandi" className="block text-xs font-medium text-[var(--secondary)]">
              Kata Sandi
            </label>
            <input
              id="sandi"
              type="password"
              required
              autoComplete="current-password"
              value={sandi}
              onChange={(e) => setSandi(e.target.value)}
              placeholder="••••••••"
              className="w-full h-10 px-3 text-sm tactile-well rounded-[6px] text-[var(--primary)] placeholder-[var(--muted)] focus:outline-none focus:border-[#2383e2] transition-colors"
            />
          </div>

          {pesanGagal && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-[6px] bg-rose-500/10 border border-rose-500/25 text-xs text-rose-600 dark:text-rose-400">
              <AlertCircle size={14} className="flex-shrink-0" />
              <span>{pesanGagal}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={masuk.isPending}
            className="w-full h-10 flex items-center justify-center gap-2 bg-[#2383e2] hover:bg-[#1a73cb] text-white text-sm font-semibold rounded-[6px] shadow-[var(--shadow-button)] cursor-pointer pressable disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {masuk.isPending ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                <span>Memproses…</span>
              </>
            ) : (
              <span>Masuk</span>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
