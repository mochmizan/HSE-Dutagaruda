import React, { useEffect, useMemo, useState } from 'react';
import { Camera, ClipboardCheck, Eye, Printer, Search } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { ConfirmModal } from '@/components/ui';
import { InspectionPageShell, KONFIG_PATROLI, KONFIG_PATROLI_KEBERSIHAN } from '@/features/inspeksi';
import { useKonteksLokasi } from '@/features/konteksLokasi';
import {
  petakanTemuanPatroli,
  useHapusTemuanPatroli,
  useLaporanPatroli,
  useUbahTemuanPatroli,
  useUnggahFotoTemuanPatroli,
} from '@/services/api/queries';
import { AddPatrolFindingModal } from './AddPatrolFindingModal';
import { PatrolChecklistCard } from './PatrolChecklistCard';
import { PatrolFeed } from './PatrolFeed';
import { PatrolPrintHeader, PatrolPrintSignatures } from './PatrolPrintChrome';
import { PatrolStats } from './PatrolStats';
import type { DrafFotoPatroli } from './types';
import type { ApiLaporanPatroli, OrientasiFoto } from '@/services/api/klien';

export type PatrolVariant = 'keamanan' | 'kebersihan';

interface PatrolPageProps {
  variant?: PatrolVariant;
  isCollapsed: boolean;
  onToggleCollapsed: () => void;
}

export const PatrolPage: React.FC<PatrolPageProps> = ({
  variant = 'keamanan',
  isCollapsed,
  onToggleCollapsed,
}) => {
  const isKebersihan = variant === 'kebersihan';
  const lokasi = useKonteksLokasi();
  const qc = useQueryClient();
  const laporanQuery = useLaporanPatroli();
  const unggahFoto = useUnggahFotoTemuanPatroli();
  const ubahTemuan = useUbahTemuanPatroli();
  const hapusTemuan = useHapusTemuanPatroli();

  const [bulan, setBulan] = useState<Date>(() => {
    const kini = new Date();
    return new Date(kini.getFullYear(), kini.getMonth(), 1);
  });
  const handleResetBulan = () => {
    const kini = new Date();
    setBulan(new Date(kini.getFullYear(), kini.getMonth(), 1));
  };
  const periode = format(bulan, 'yyyy-MM');
  const labelBulan = format(bulan, 'MMMM yyyy', { locale: idLocale });
  const isBulanIni = (() => {
    const kini = new Date();
    return bulan.getFullYear() === kini.getFullYear() && bulan.getMonth() === kini.getMonth();
  })();

  const [cari, setCari] = useState('');
  const [lokasiInput, setLokasiInput] = useState('');
  const siteTersinkron = React.useRef<string | null>(null);
  useEffect(() => {
    if (!lokasi.siteId) return;
    if (siteTersinkron.current !== lokasi.siteId) {
      siteTersinkron.current = lokasi.siteId;
      setLokasiInput(lokasi.siteName ?? '');
    }
  }, [lokasi.siteId, lokasi.siteName]);
  const lokasiKerja = lokasiInput.trim() || lokasi.siteName;

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [konfirmasiHapusId, setKonfirmasiHapusId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'foto' | 'checklist'>('foto');

  const laporanSite = useMemo(
    () => (laporanQuery.data ?? []).filter((l) => l.siteId === lokasi.siteId),
    [laporanQuery.data, lokasi.siteId],
  );
  const findings = useMemo(
    () =>
      petakanTemuanPatroli(laporanSite).filter((f) =>
        isKebersihan
          ? f.locationNote.startsWith('[KEBERSIHAN]')
          : !f.locationNote.startsWith('[KEBERSIHAN]'),
      ),
    [laporanSite, isKebersihan],
  );

  const umpanBulan = useMemo(
    () =>
      findings
        .filter((f) => f.tanggal.startsWith(periode))
        .sort((a, b) => b.tanggal.localeCompare(a.tanggal)),
    [findings, periode],
  );

  const tampil = useMemo(() => {
    const q = cari.trim().toLowerCase();
    if (!q) return umpanBulan;
    return umpanBulan.filter((f) => f.caption.toLowerCase().includes(q));
  }, [umpanBulan, cari]);

  const laporanTerbaru: ApiLaporanPatroli | null = useMemo(() => {
    const daftar = [...laporanSite].sort((a, b) => b.patrolDate.localeCompare(a.patrolDate));
    return daftar[0] ?? null;
  }, [laporanSite]);

  const handleAdd = (draf: DrafFotoPatroli) => {
    if (!lokasi.siteId) {
      window.alert('Lokasi belum dipilih. Pilih lokasi dahulu.');
      return;
    }
    unggahFoto.mutate(
      {
        siteId: lokasi.siteId,
        patrolDate: draf.tanggal,
        file: draf.file,
        description: draf.caption,
        locationNote: isKebersihan ? `[KEBERSIHAN] ${lokasiKerja || lokasi.siteName || 'Kantor Pusat'}` : (lokasiKerja || undefined),
      },
      { onSuccess: () => setIsAddOpen(false) },
    );
  };

  const handleUbahCaption = async (findingId: string, description: string) => {
    await ubahTemuan.mutateAsync({ findingId, description });
  };

  const handleUbahOrientasi = async (findingId: string, orientation: OrientasiFoto) => {
    await ubahTemuan.mutateAsync({ findingId, orientation });
  };

  const handleKonfirmasiHapus = () => {
    if (!konfirmasiHapusId) return;
    const id = konfirmasiHapusId;
    setKonfirmasiHapusId(null);
    hapusTemuan.mutate(id, {
      onSettled: () => {
        void qc.invalidateQueries({ queryKey: ['umpan'] });
      },
    });
  };

  const bukaHalamanCetakPatrol = (autoPrint = false, mode: 'foto' | 'checklist' = 'foto') => {
    const params = new URLSearchParams({
      cetak: isKebersihan ? 'patrol-kebersihan' : 'patrol',
      bulan: periode,
    });
    if (mode === 'checklist') params.set('mode', 'checklist');
    if (autoPrint) params.set('autoprint', '1');
    window.open(
      `${window.location.origin}${window.location.pathname}?${params.toString()}`,
      '_blank',
      'noopener',
    );
  };

  return (
    <InspectionPageShell
      config={isKebersihan ? KONFIG_PATROLI_KEBERSIHAN : KONFIG_PATROLI}
      namaProyek={lokasi.namaProyek}
      siteName={lokasi.siteName}
      isCollapsed={isCollapsed}
      onToggleCollapsed={onToggleCollapsed}
      bulan={bulan}
      tampilkanReset={!isBulanIni}
      onResetBulan={handleResetBulan}
      onPilihBulan={setBulan}
      onTambah={() => setIsAddOpen(true)}
      ikonTambah={<Camera size={13} strokeWidth={2.2} />}
      jangkarEkspor={laporanTerbaru?.id ?? null}
      namaBerkas={periode}
      onCetak={() => bukaHalamanCetakPatrol(true, activeTab)}
      kepalaCetak={
        <PatrolPrintHeader
          lokasi={lokasiKerja}
          labelBulan={labelBulan}
          tanggalTerbaru={umpanBulan[0]?.tanggal ?? ''}
        />
      }
      statistik={<PatrolStats total={findings.length} bulanIni={umpanBulan.length} labelBulan={labelBulan} />}
      saring={
        <div className="no-print space-y-2.5 pb-3 mb-3 border-b border-[var(--border)]">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div
              role="tablist"
              aria-label="Bagian Safety Patrol"
              className="inline-flex items-center gap-1 p-0.5 rounded-[6px] border border-[var(--border)] bg-[var(--bg-hover)]/60"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'foto'}
                onClick={() => setActiveTab('foto')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[4px] cursor-pointer pressable transition-colors ${
                  activeTab === 'foto'
                    ? 'bg-[var(--bg-main)] text-[var(--primary)] shadow-2xs'
                    : 'text-[var(--muted)] hover:text-[var(--primary)]'
                }`}
              >
                <Camera size={12} />
                <span>Dokumentasi Foto</span>
                <span className="px-1.5 py-0.2 rounded text-[10px] font-mono tabular-nums bg-[var(--bg-hover)] text-[var(--muted)]">
                  {umpanBulan.length}
                </span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'checklist'}
                onClick={() => setActiveTab('checklist')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[4px] cursor-pointer pressable transition-colors ${
                  activeTab === 'checklist'
                    ? 'bg-[var(--bg-main)] text-[var(--primary)] shadow-2xs'
                    : 'text-[var(--muted)] hover:text-[var(--primary)]'
                }`}
              >
                <ClipboardCheck size={12} />
                <span>Checklist Inspeksi</span>
              </button>
            </div>

            {activeTab === 'foto' && (
              <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                <div className="relative min-w-[170px] flex-1 sm:flex-initial">
                  <Search
                    size={12}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--muted)]"
                  />
                  <input
                    type="text"
                    placeholder="Cari keterangan foto…"
                    value={cari}
                    onChange={(e) => setCari(e.target.value)}
                    aria-label="Cari keterangan foto"
                    className="w-full pl-7 pr-2.5 py-1.5 text-xs bg-[var(--bg-main)] border border-[var(--border)] rounded-[4px] text-[var(--primary)] placeholder-[var(--muted)] focus:outline-none focus:border-[#2f80ed]"
                  />
                </div>
                <input
                  type="text"
                  value={lokasiInput}
                  onChange={(e) => setLokasiInput(e.target.value)}
                  placeholder={lokasi.siteName}
                  aria-label="Lokasi Kerja"
                  title="Lokasi kerja untuk unggahan dan kop cetak"
                  className="min-w-[150px] flex-1 sm:flex-initial text-xs px-2.5 py-1.5 rounded-[4px] border border-[var(--border)] bg-[var(--bg-main)] text-[var(--primary)] placeholder-[var(--muted)] focus:outline-none focus:border-[#2f80ed]"
                />
                <button
                  type="button"
                  onClick={() => bukaHalamanCetakPatrol(false, 'foto')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[4px] border border-[var(--border)] bg-[var(--bg-main)] hover:bg-[var(--bg-hover)] text-[var(--primary)] cursor-pointer pressable tabular-nums"
                >
                  <Eye size={13} />
                  <span>Pratinjau Cetak</span>
                </button>
                <button
                  type="button"
                  onClick={() => bukaHalamanCetakPatrol(true, 'foto')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[4px] bg-[#2f80ed] hover:bg-[#2b77d4] text-white shadow-2xs cursor-pointer pressable tabular-nums"
                >
                  <Printer size={13} />
                  <span>Cetak Laporan Patroli</span>
                </button>
              </div>
            )}
          </div>

          {activeTab === 'foto' && (
            <p className="text-xs text-[var(--muted)]">
              Menampilkan{' '}
              <span className="font-bold text-[var(--primary)] tabular-nums">{tampil.length}</span>{' '}
              dari <span className="tabular-nums">{umpanBulan.length}</span> foto — {labelBulan}
            </p>
          )}
        </div>
      }
      isi={
        <div className="space-y-3 pb-8 flex-1">
          {activeTab === 'checklist' ? (
            <PatrolChecklistCard
              siteId={lokasi.siteId}
              siteName={lokasiKerja}
              variant={variant}
              period={periode}
              labelBulan={labelBulan}
              onCetakChecklist={() => bukaHalamanCetakPatrol(false, 'checklist')}
            />
          ) : (
            <PatrolFeed
              findings={tampil}
              totalBulan={umpanBulan.length}
              onHapus={setKonfirmasiHapusId}
              onUbahCaption={handleUbahCaption}
              onUbahOrientasi={handleUbahOrientasi}
            />
          )}
        </div>
      }
      tandaTangan={<PatrolPrintSignatures />}
      modals={
        <>
          <AddPatrolFindingModal
            isOpen={isAddOpen}
            onClose={() => setIsAddOpen(false)}
            onAddFinding={handleAdd}
            isMenyimpan={unggahFoto.isPending}
          />
          <ConfirmModal
            isOpen={konfirmasiHapusId !== null}
            title="Hapus Foto Patroli"
            message="Foto patroli ini beserta keterangannya akan dihapus permanen. Lanjutkan?"
            confirmLabel="Ya, hapus"
            accent="#eb5757"
            requireText="HAPUS"
            onClose={() => setKonfirmasiHapusId(null)}
            onConfirm={handleKonfirmasiHapus}
          />
        </>
      }
    />
  );
};
