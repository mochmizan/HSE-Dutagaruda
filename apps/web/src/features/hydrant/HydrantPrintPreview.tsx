import React, { useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { PrintCustomizationBar } from '@/components/ui';
import { usePrintHeaderImages } from '@/lib/printHeaderConfig';
import { PENANDATANGAN_DEFAULT } from '@/lib/penandatanganDefault';
import {
  PROCEDURAL_PRINT_CSS,
  renderHydrantLaporanSheet,
  renderHydrantMonthlySheets,
  type HydrantLaporanPrintPayload,
  type HydrantMonthlyPrintPayload,
} from '@/lib/proceduralPrintTemplates';
import { ambilFotoInspeksi, type ApiFoto, type OrientasiFoto } from '@/services/api/klien';
import { livePhotoUrl } from '@/services/api/liveClient';
import {
  petakanUnitHidran,
  useInspeksiHidran,
  useUnitHidran,
} from '@/services/api/queries';
import { useKonteksLokasi } from '@/features/konteksLokasi';
import { LABEL_KOMPONEN, daftarCatatanStatusHidran, uraiCatatan } from './catatanHidran';

export type ModeCetakHydrant = 'checklist' | 'laporan' | 'semua';

interface HydrantPrintPreviewProps {
  bulan?: string;
  modeAwal?: ModeCetakHydrant;
  autoPrint?: boolean;
  onKembali: () => void;
}

function bulanBerjalan(): string {
  return format(new Date(), 'yyyy-MM');
}

const BULAN_PENDEK = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function tanggalSingkat(iso?: string): string {
  if (!iso) return '';
  const m = iso.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  return `${Number(m[3])}-${BULAN_PENDEK[Number(m[2]) - 1] ?? ''}-${m[1].slice(2)}`;
}

function statusTeksHydrant(status?: string): string {
  if (status === 'LAYAK') return 'Standar';
  if (status === 'LAYAK_DENGAN_CATATAN') return 'Standar dengan Catatan';
  if (status === 'TIDAK_LAYAK') return 'Tidak Standar';
  return 'Belum Diperiksa';
}

interface FotoRef {
  src: string;
  orientation: OrientasiFoto;
}

interface BuktiHydrantSlot {
  pemeriksaan?: FotoRef;
  checklist?: FotoRef;
  temuan: Array<{ id: string; src: string; caption: string; orientation: OrientasiFoto }>;
}

function useBuktiHydrant(inspeksiIds: string[]): { peta: Record<string, BuktiHydrantSlot>; selesai: boolean } {
  const [peta, setPeta] = useState<Record<string, BuktiHydrantSlot>>({});
  const [selesai, setSelesai] = useState(false);
  const kunci = inspeksiIds.join('|');
  useEffect(() => {
    if (inspeksiIds.length === 0) {
      setPeta({});
      setSelesai(true);
      return;
    }
    let batal = false;
    setSelesai(false);
    void (async () => {
      const hasil = await Promise.all(
        inspeksiIds.map(async (id) => {
          try {
            const res = await ambilFotoInspeksi('hydrant', id);
            const items = (res.items as (ApiFoto & { createdAt: string })[])
              .slice()
              .sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0));
            const bukti = items.filter((f) => !f.temuan);
            const temuan = items.filter((f) => f.temuan);

            const checklistFoto = bukti.find((f) => /checklist|kartu/i.test(f.caption ?? ''));
            const pemeriksaanFoto =
              bukti.find((f) => f.id !== checklistFoto?.id) ?? bukti[0];

            const checklistTarget = checklistFoto ?? bukti[1];

            return [
              id,
              {
                pemeriksaan: pemeriksaanFoto
                  ? {
                      src: livePhotoUrl(pemeriksaanFoto.id),
                      orientation: pemeriksaanFoto.orientation ?? 'auto',
                    }
                  : undefined,
                checklist: checklistTarget
                  ? {
                      src: livePhotoUrl(checklistTarget.id),
                      orientation: checklistTarget.orientation ?? 'auto',
                    }
                  : undefined,
                temuan: temuan.map((t) => ({
                  id: t.id,
                  src: livePhotoUrl(t.id),
                  caption: (t.caption ?? '').trim() || 'Catatan temuan tambahan',
                  orientation: t.orientation ?? 'auto',
                })),
              },
            ] as const;
          } catch {
            return [id, { temuan: [] }] as const;
          }
        }),
      );
      if (!batal) {
        setPeta(Object.fromEntries(hasil));
        setSelesai(true);
      }
    })();
    return () => {
      batal = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kunci]);
  return { peta, selesai };
}

function mapStatusAlat(st?: string): string {
  if (st === 'LAYAK') return 'STANDAR';
  if (st === 'TIDAK_LAYAK') return 'DIBAWAH';
  if (st === 'HILANG') return 'HILANG';
  return '';
}

function splitCatatanHydrant(raw: string): { temuan: string; rekomendasi: string } {
  const parsed = uraiCatatan(raw);
  const temuanParts: string[] = [];
  for (const [key, label] of Object.entries(LABEL_KOMPONEN)) {
    const val = parsed.catatanKomponen[key]?.trim();
    if (val) temuanParts.push(`${label}: ${val}`);
  }
  if (parsed.tambahan.trim()) temuanParts.push(parsed.tambahan.trim());
  return {
    temuan: temuanParts.join('\n'),
    rekomendasi: parsed.tindakLanjut.trim(),
  };
}

export const HydrantPrintPreview: React.FC<HydrantPrintPreviewProps> = ({
  bulan,
  modeAwal = 'checklist',
  autoPrint,
  onKembali,
}) => {
  const period = /^\d{4}-\d{2}$/.test(bulan ?? '') ? (bulan as string) : bulanBerjalan();
  const [mode, setMode] = useState<ModeCetakHydrant>(modeAwal);

  const lokasi = useKonteksLokasi();
  const unitQuery = useUnitHidran();
  const inspeksiQuery = useInspeksiHidran();

  const unitSite = useMemo(
    () => (unitQuery.data ?? []).filter((u) => u.siteId === lokasi.siteId),
    [unitQuery.data, lokasi.siteId],
  );
  const inspeksiSite = useMemo(() => {
    const idUnit = new Set(unitSite.map((u) => u.id));
    return (inspeksiQuery.data ?? []).filter((i) => idUnit.has(i.unitId));
  }, [inspeksiQuery.data, unitSite]);

  const units = useMemo(
    () => petakanUnitHidran(unitSite, inspeksiSite, lokasi.zonaIdKeNama, period),
    [unitSite, inspeksiSite, lokasi.zonaIdKeNama, period],
  );

  const inspeksiBulan = useMemo(
    () => inspeksiSite.filter((i) => i.period.startsWith(period)),
    [inspeksiSite, period],
  );
  const perUnit = useMemo(() => new Map(inspeksiBulan.map((i) => [i.unitId, i])), [inspeksiBulan]);

  const { peta: buktiSlot, selesai: buktiSelesai } = useBuktiHydrant(
    useMemo(() => inspeksiBulan.map((i) => i.id), [inspeksiBulan]),
  );



  const monthDate = useMemo(() => {
    const [y, m] = period.split('-').map(Number);
    return new Date(y, m - 1, 1);
  }, [period]);
  const monthLabel = format(monthDate, 'MMMM yyyy', { locale: idLocale });
  const namaBulanDefault = format(monthDate, 'MMMM', { locale: idLocale });
  const tahunDefault = period.slice(0, 4);

  const tanggalDaftarDefault = useMemo(() => {
    const hari = [
      ...new Set(
        inspeksiBulan
          .map((i) => {
            const m = i.createdAt.match(/\d{4}-\d{2}-(\d{2})/);
            return m ? Number(m[1]) : NaN;
          })
          .filter((n) => Number.isFinite(n)),
      ),
    ].sort((a, b) => a - b);
    if (hari.length === 0) return monthLabel;
    if (hari.length === 1) return `${hari[0]} ${monthLabel}`;
    return `${hari.slice(0, -1).join(', ')} dan ${hari[hari.length - 1]} ${monthLabel}`;
  }, [inspeksiBulan, monthLabel]);

  const { config: headerLogos, setConfig: setHeaderLogos } = usePrintHeaderImages();

  // Customizable Header fields
  const [judulChecklist, setJudulChecklist] = useState('CHECKLIST BULANAN HYDRANT');
  const [judulLaporan, setJudulLaporan] = useState('LAPORAN PEMERIKSAAN HYDRANT');
  const [headerLokasi, setHeaderLokasi] = useState('');
  const [headerPeriode, setHeaderPeriode] = useState('');
  const [headerTanggal, setHeaderTanggal] = useState('');
  const [headerKeterangan, setHeaderKeterangan] = useState('Keterangan : Standar (✓), Tidak Standar (X)');

  // Handsign / Penandatangan (kosongkan jika tidak ingin dicetak)
  const [petugasHeader, setPetugasHeader] = useState('Petugas Pemeriksa :');
  const [petugasNama, setPetugasNama] = useState<string>(PENANDATANGAN_DEFAULT.petugas.nama);
  const [tabelPetugas, setTabelPetugas] = useState<string>(PENANDATANGAN_DEFAULT.petugas.nama);
  const [petugasJabatan, setPetugasJabatan] = useState<string>(PENANDATANGAN_DEFAULT.petugas.jabatan);
  const [diketahuiHeader, setDiketahuiHeader] = useState('Diketahui Oleh :');
  const [diketahuiNama, setDiketahuiNama] = useState('');
  const [diketahuiJabatan, setDiketahuiJabatan] = useState('');
  const [mengetahuiHeader, setMengetahuiHeader] = useState('Mengetahui / Disetujui Oleh :');
  const [mengetahuiNama, setMengetahuiNama] = useState<string>(PENANDATANGAN_DEFAULT.pengesah.nama);
  const [mengetahuiJabatan, setMengetahuiJabatan] = useState<string>(PENANDATANGAN_DEFAULT.pengesah.jabatan);

  const resolvedSite = (headerLokasi.trim() || lokasi.siteName || 'KANTOR PUSAT').toUpperCase();

  const payloadChecklist: HydrantMonthlyPrintPayload = useMemo(
    () => ({
      headerLogos,
      documentTitle: judulChecklist.trim() || 'CHECKLIST BULANAN HYDRANT',
      documentSubtitle: resolvedSite,
      siteName: resolvedSite,
      period: headerPeriode.trim() || monthLabel,
      inspectionDate: headerTanggal.trim() || tanggalDaftarDefault,
      rows: units.map((u, idx) => {
        const insp = perUnit.get(u.id);
        const slot = insp ? buktiSlot[insp.id] : undefined;
        const st = insp?.overallStatus ?? u.completedReport?.overallStatus ?? u.draftDetails?.overallStatus;
        const rawNotes = insp?.notes ?? u.completedReport?.summaryNotes ?? u.draftDetails?.notes ?? '';
        return {
          no: idx + 1,
          zoneName: u.zoneName,
          kode: u.kode.replace(/^Hydrant\s*/i, ''),
          pemeriksaanSrc: slot?.pemeriksaan?.src ?? null,
          pemeriksaanOrientation: slot?.pemeriksaan?.orientation,
          checklistSrc: slot?.checklist?.src ?? null,
          checklistOrientation: slot?.checklist?.orientation,
          statusText: statusTeksHydrant(st),
          statusNotes: daftarCatatanStatusHidran(rawNotes),
        };
      }),
      temuan: units.flatMap((u) => {
        const insp = perUnit.get(u.id);
        const slot = insp ? buktiSlot[insp.id] : undefined;
        return (slot?.temuan ?? []).map((t) => ({
          src: t.src,
          caption: t.caption,
          kode: u.kode,
          zoneName: u.zoneName,
          orientation: t.orientation,
        }));
      }).map((item, idx) => ({ no: idx + 1, ...item })),
      signatures: {
        petugasHeader,
        petugasNama,
        petugasJabatan,
        diketahuiHeader,
        diketahuiNama,
        diketahuiJabatan,
        mengetahuiHeader,
        mengetahuiNama,
        mengetahuiJabatan,
      },
    }),
    [
      headerLogos,
      judulChecklist,
      resolvedSite,
      headerPeriode,
      monthLabel,
      headerTanggal,
      tanggalDaftarDefault,
      units,
      perUnit,
      buktiSlot,
      petugasHeader,
      petugasNama,
      tabelPetugas,
      petugasJabatan,
      diketahuiHeader,
      diketahuiNama,
      diketahuiJabatan,
      mengetahuiHeader,
      mengetahuiNama,
      mengetahuiJabatan,
    ],
  );

  const payloadLaporan: HydrantLaporanPrintPayload = useMemo(
    () => ({
      headerLogos,
      documentTitle: judulLaporan.trim() || 'LAPORAN PEMERIKSAAN HYDRANT',
      keteranganLabel: headerKeterangan.trim() || 'Keterangan : Standar (✓), Tidak Standar (X)',
      tahun: tahunDefault,
      bulan: headerPeriode.trim() || namaBulanDefault,
      siteName: resolvedSite,
      rows: units.map((u, idx) => {
        const insp = perUnit.get(u.id);
        const rawNotes = insp?.notes ?? '';
        const { temuan, rekomendasi } = splitCatatanHydrant(rawNotes);
        return {
          no: idx + 1,
          kode: u.kode,
          box: mapStatusAlat(insp?.boxHydrant),
          hose: mapStatusAlat(insp?.fireHose),
          coupling: mapStatusAlat(insp?.hoseCoupling),
          rack: mapStatusAlat(insp?.hoseRack),
          nozzle: mapStatusAlat(insp?.nozzle),
          valve: mapStatusAlat(insp?.valvePillar),
          tanggal: tanggalSingkat(insp?.createdAt),
          petugas: insp ? (tabelPetugas.trim() || petugasNama.trim()) : '',
          temuan,
          rekomendasi,
        };
      }),
      signatures: {
        petugasHeader,
        petugasNama,
        petugasJabatan,
        diketahuiHeader,
        diketahuiNama,
        diketahuiJabatan,
        mengetahuiHeader,
        mengetahuiNama,
        mengetahuiJabatan,
      },
    }),
    [
      headerLogos,
      judulLaporan,
      headerKeterangan,
      tahunDefault,
      headerPeriode,
      namaBulanDefault,
      resolvedSite,
      units,
      perUnit,
      petugasHeader,
      petugasNama,
      tabelPetugas,
      petugasJabatan,
      diketahuiHeader,
      diketahuiNama,
      diketahuiJabatan,
      mengetahuiHeader,
      mengetahuiNama,
      mengetahuiJabatan,
    ],
  );

  const sheetsHtml = useMemo(() => {
    if (mode === 'laporan') return renderHydrantLaporanSheet(payloadLaporan);
    if (mode === 'semua') {
      return `${renderHydrantMonthlySheets(payloadChecklist)}\n${renderHydrantLaporanSheet(payloadLaporan)}`;
    }
    return renderHydrantMonthlySheets(payloadChecklist);
  }, [mode, payloadChecklist, payloadLaporan]);

  const isLandscape = mode === 'laporan';
  const memuat = unitQuery.isPending || inspeksiQuery.isPending || !buktiSelesai;

  useEffect(() => {
    if (!autoPrint || memuat) return;
    const t = window.setTimeout(() => {
      window.print();
    }, 350);
    return () => window.clearTimeout(t);
  }, [autoPrint, memuat]);

  const resetDefaults = () => {
    setJudulChecklist('CHECKLIST BULANAN HYDRANT');
    setJudulLaporan('LAPORAN PEMERIKSAAN HYDRANT');
    setHeaderLokasi('');
    setHeaderPeriode('');
    setHeaderTanggal('');
    setHeaderKeterangan('Keterangan : Standar (✓), Tidak Standar (X)');
    setPetugasHeader('Petugas Pemeriksa :');
    setPetugasNama(PENANDATANGAN_DEFAULT.petugas.nama);
    setTabelPetugas(PENANDATANGAN_DEFAULT.petugas.nama);
    setPetugasJabatan(PENANDATANGAN_DEFAULT.petugas.jabatan);
    setDiketahuiHeader('Diketahui Oleh :');
    setDiketahuiNama('');
    setDiketahuiJabatan('');
    setMengetahuiHeader('Mengetahui / Disetujui Oleh :');
    setMengetahuiNama(PENANDATANGAN_DEFAULT.pengesah.nama);
    setMengetahuiJabatan(PENANDATANGAN_DEFAULT.pengesah.jabatan);
  };

  return (
    <div className="flex-1 flex flex-col min-h-screen overflow-y-auto bg-[#fafafa] print:bg-white text-neutral-900 px-6 py-4 print:p-0 font-sans select-none">
      <style>{`@page { size: A4 ${isLandscape ? 'landscape' : 'portrait'}; margin: 0; }\n${PROCEDURAL_PRINT_CSS}`}</style>

      <PrintCustomizationBar
        backLabel="← Kembali ke Halaman Hydrant"
        onKembali={onKembali}
        title={
          mode === 'checklist'
            ? 'Pratinjau Cetak Checklist Bulanan Hydrant'
            : mode === 'laporan'
              ? 'Pratinjau Cetak Laporan Pemeriksaan Hydrant'
              : 'Pratinjau Cetak Hydrant Lengkap'
        }
        subtitle={`${lokasi.siteName} · Periode ${period}`}
        memuat={memuat}
        onPrint={() => window.print()}
        onResetDefaults={resetDefaults}
        onClearSigners={() => {
          setPetugasNama('');
          setDiketahuiNama('');
          setMengetahuiNama('');
        }}
        modeSelector={
          <div className="flex items-center gap-1 bg-neutral-100 p-1 rounded-[6px] border border-neutral-200 text-xs">
            <button
              type="button"
              onClick={() => setMode('checklist')}
              className={`px-2.5 py-1 rounded-[4px] font-semibold cursor-pointer pressable ${
                mode === 'checklist' ? 'bg-white text-neutral-900 shadow-xs' : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              1. Checklist (Portrait)
            </button>
            <button
              type="button"
              onClick={() => setMode('laporan')}
              className={`px-2.5 py-1 rounded-[4px] font-semibold cursor-pointer pressable ${
                mode === 'laporan' ? 'bg-white text-neutral-900 shadow-xs' : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              2. Laporan (Landscape)
            </button>
            <button
              type="button"
              onClick={() => setMode('semua')}
              className={`px-2.5 py-1 rounded-[4px] font-semibold cursor-pointer pressable ${
                mode === 'semua' ? 'bg-white text-neutral-900 shadow-xs' : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              Gabungan
            </button>
          </div>
        }
        headerImageConfig={headerLogos}
        onHeaderImageChange={setHeaderLogos}
        headerFields={[
          {
            key: 'judul',
            label: mode === 'laporan' ? 'Judul Laporan' : 'Judul Checklist',
            value: mode === 'laporan' ? judulLaporan : judulChecklist,
            onChange: mode === 'laporan' ? setJudulLaporan : setJudulChecklist,
          },
          {
            key: 'lokasi',
            label: 'Lokasi / Subjudul',
            value: headerLokasi,
            onChange: setHeaderLokasi,
            placeholder: lokasi.siteName || 'KANTOR PUSAT',
          },
          {
            key: 'periode',
            label: mode === 'laporan' ? 'Bulan' : 'Periode',
            value: headerPeriode,
            onChange: setHeaderPeriode,
            placeholder: mode === 'laporan' ? namaBulanDefault : monthLabel,
          },
          mode === 'laporan'
            ? {
                key: 'keterangan',
                label: 'Teks Keterangan',
                value: headerKeterangan,
                onChange: setHeaderKeterangan,
              }
            : {
                key: 'tanggal',
                label: 'Tanggal Inspeksi',
                value: headerTanggal,
                onChange: setHeaderTanggal,
                placeholder: tanggalDaftarDefault,
              },
        ]}
        signerFields={[
          {
            id: 'petugas',
            headerLabel: petugasHeader,
            onHeaderLabelChange: setPetugasHeader,
            nama: petugasNama,
            onNamaChange: (val: string) => {
              setPetugasNama(val);
              if (val.trim()) setTabelPetugas(val);
            },
            jabatan: petugasJabatan,
            onJabatanChange: setPetugasJabatan,
          },
          {
            id: 'diketahui',
            headerLabel: diketahuiHeader,
            onHeaderLabelChange: setDiketahuiHeader,
            nama: diketahuiNama,
            onNamaChange: setDiketahuiNama,
            jabatan: diketahuiJabatan,
            onJabatanChange: setDiketahuiJabatan,
          },
          {
            id: 'mengetahui',
            headerLabel: mengetahuiHeader,
            onHeaderLabelChange: setMengetahuiHeader,
            nama: mengetahuiNama,
            onNamaChange: setMengetahuiNama,
            jabatan: mengetahuiJabatan,
            onJabatanChange: setMengetahuiJabatan,
          },
        ]}
      />

      {memuat ? (
        <p className="no-print text-xs text-neutral-600 tabular-nums text-center py-8">
          Memuat data inspeksi Hydrant…
        </p>
      ) : (
        <div className="procedural-print-canvas">
          <div dangerouslySetInnerHTML={{ __html: sheetsHtml }} />
          <div id="pdf-ready" data-status="ready"></div>
        </div>
      )}
    </div>
  );
};
